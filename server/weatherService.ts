import { z } from 'zod';
import { computeSprayWindow, weatherCodeToCondition } from '../shared/sprayWindow.js';
import type { DailyForecast, WeatherSnapshot } from '../shared/schemas.js';
import { config } from './config.js';

const OpenMeteoResponseSchema = z.object({
  current: z.object({
    temperature_2m: z.number(),
    relative_humidity_2m: z.number().optional().default(60),
    wind_speed_10m: z.number().optional().default(8),
    weather_code: z.number().optional().default(1),
  }),
  daily: z.object({
    time: z.array(z.string()).min(1),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
    precipitation_probability_max: z.array(z.number().nullable()).optional(),
    precipitation_sum: z.array(z.number().nullable()).optional(),
    relative_humidity_2m_mean: z.array(z.number().nullable()).optional(),
    wind_speed_10m_max: z.array(z.number().nullable()).optional(),
    weather_code: z.array(z.number().nullable()).optional(),
  }),
});

export function buildFallbackWeather(
  latitude: number,
  longitude: number,
  locationName?: string,
  reason = 'Live weather service temporarily unavailable'
): WeatherSnapshot {
  const month = new Date().getUTCMonth(); // 0-11
  const absLat = Math.abs(latitude);
  const isNorthern = latitude >= 0;
  // Simple seasonal curve adjusted by latitude
  const seasonalOffset = isNorthern
    ? Math.sin(((month - 2) / 12) * Math.PI * 2) * 5
    : Math.sin(((month - 8) / 12) * Math.PI * 2) * 5;
  const baseMax = Math.max(16, Math.min(39, 32 - absLat * 0.22 + seasonalOffset));
  const isMonsoon = isNorthern ? month >= 5 && month <= 9 : month >= 11 || month <= 3;

  const seed = Math.abs(Math.round(latitude * 13 + longitude * 7));
  const today = new Date();
  const daily: DailyForecast[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + i));
    const dateStr = d.toISOString().slice(0, 10);
    const wave = ((seed + i * 17) % 11) - 5;
    const tempMaxC = Math.round((baseMax + wave * 0.4) * 10) / 10;
    const tempMinC = Math.round((tempMaxC - 8.5 - (i % 3) * 0.7) * 10) / 10;
    const rainPattern = isMonsoon ? [55, 25, 15, 45, 70, 20, 10] : [10, 15, 35, 5, 10, 20, 5];
    const rainProbPct = rainPattern[(seed + i) % rainPattern.length];
    const precipitationMm = rainProbPct >= 50 ? Math.round((rainProbPct / 12) * 10) / 10 : rainProbPct >= 30 ? 1.2 : 0;
    const humidityPct = Math.max(32, Math.min(88, (isMonsoon ? 72 : 52) + Math.round(wave * 2)));
    const windSpeedKmh = Math.max(4, Math.min(25, 9 + ((seed + i * 5) % 12)));
    const weatherCode = rainProbPct >= 60 ? 61 : rainProbPct >= 35 ? 80 : rainProbPct >= 20 ? 2 : 1;

    return {
      date: dateStr,
      tempMaxC,
      tempMinC,
      rainProbPct,
      precipitationMm,
      humidityPct,
      windSpeedKmh,
      weatherCode,
      condition: weatherCodeToCondition(weatherCode),
    };
  });

  const sprayWindow = computeSprayWindow(daily);

  return {
    location: {
      latitude,
      longitude,
      name: locationName,
    },
    fetchedAt: new Date().toISOString(),
    source: 'fallback',
    fallbackReason: reason,
    current: {
      temperatureC: Math.round(((daily[0].tempMaxC + daily[0].tempMinC) / 2 + 1.5) * 10) / 10,
      humidityPct: daily[0].humidityPct,
      windSpeedKmh: daily[0].windSpeedKmh,
      rainProbPct: daily[0].rainProbPct,
      weatherCode: daily[0].weatherCode,
      condition: daily[0].condition,
    },
    daily,
    sprayWindow,
  };
}

export async function fetchWeatherSnapshot(
  latitude: number,
  longitude: number,
  locationName?: string
): Promise<WeatherSnapshot> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code');
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,relative_humidity_2m_mean,wind_speed_10m_max'
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.weatherTimeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Open-Meteo returned HTTP ${response.status}`);
    }
    const raw = await response.json();
    const parsed = OpenMeteoResponseSchema.parse(raw);

    const daily: DailyForecast[] = parsed.daily.time.slice(0, 7).map((date, idx) => {
      const code = parsed.daily.weather_code?.[idx] ?? 1;
      return {
        date,
        tempMaxC: Math.round((parsed.daily.temperature_2m_max[idx] ?? 28) * 10) / 10,
        tempMinC: Math.round((parsed.daily.temperature_2m_min[idx] ?? 19) * 10) / 10,
        rainProbPct: Math.round(parsed.daily.precipitation_probability_max?.[idx] ?? 0),
        precipitationMm: Math.round((parsed.daily.precipitation_sum?.[idx] ?? 0) * 10) / 10,
        humidityPct: Math.round(parsed.daily.relative_humidity_2m_mean?.[idx] ?? parsed.current.relative_humidity_2m),
        windSpeedKmh: Math.round((parsed.daily.wind_speed_10m_max?.[idx] ?? parsed.current.wind_speed_10m) * 10) / 10,
        weatherCode: code,
        condition: weatherCodeToCondition(code),
      };
    });

    const sprayWindow = computeSprayWindow(daily);

    return {
      location: {
        latitude,
        longitude,
        name: locationName,
      },
      fetchedAt: new Date().toISOString(),
      source: 'open-meteo',
      current: {
        temperatureC: Math.round(parsed.current.temperature_2m * 10) / 10,
        humidityPct: Math.round(parsed.current.relative_humidity_2m),
        windSpeedKmh: Math.round(parsed.current.wind_speed_10m * 10) / 10,
        rainProbPct: daily[0]?.rainProbPct ?? 0,
        weatherCode: parsed.current.weather_code,
        condition: weatherCodeToCondition(parsed.current.weather_code),
      },
      daily,
      sprayWindow,
    };
  } catch (err) {
    const reason =
      err instanceof Error && err.name === 'AbortError'
        ? 'Live weather request timed out'
        : 'Could not reach live weather API (Open-Meteo)';
    return buildFallbackWeather(latitude, longitude, locationName, reason);
  } finally {
    clearTimeout(timer);
  }
}

export interface GeocodeResult {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  displayName: string;
}

const KNOWN_LOCATIONS: GeocodeResult[] = [
  { name: 'Hyderabad', admin1: 'Telangana', country: 'India', latitude: 17.385, longitude: 78.4867, displayName: 'Hyderabad, Telangana, India' },
  { name: 'Warangal', admin1: 'Telangana', country: 'India', latitude: 17.9689, longitude: 79.5941, displayName: 'Warangal, Telangana, India' },
  { name: 'Guntur', admin1: 'Andhra Pradesh', country: 'India', latitude: 16.3067, longitude: 80.4365, displayName: 'Guntur, Andhra Pradesh, India' },
  { name: 'Vijayawada', admin1: 'Andhra Pradesh', country: 'India', latitude: 16.5062, longitude: 80.648, displayName: 'Vijayawada, Andhra Pradesh, India' },
  { name: 'Nashik', admin1: 'Maharashtra', country: 'India', latitude: 19.9975, longitude: 73.7898, displayName: 'Nashik, Maharashtra, India' },
  { name: 'Pune', admin1: 'Maharashtra', country: 'India', latitude: 18.5204, longitude: 73.8567, displayName: 'Pune, Maharashtra, India' },
  { name: 'Ludhiana', admin1: 'Punjab', country: 'India', latitude: 30.901, longitude: 75.8573, displayName: 'Ludhiana, Punjab, India' },
  { name: 'Coimbatore', admin1: 'Tamil Nadu', country: 'India', latitude: 11.0168, longitude: 76.9558, displayName: 'Coimbatore, Tamil Nadu, India' },
  { name: 'Mysuru', admin1: 'Karnataka', country: 'India', latitude: 12.2958, longitude: 76.6394, displayName: 'Mysuru, Karnataka, India' },
  { name: 'Indore', admin1: 'Madhya Pradesh', country: 'India', latitude: 22.7196, longitude: 75.8577, displayName: 'Indore, Madhya Pradesh, India' },
  { name: 'Fresno', admin1: 'California', country: 'United States', latitude: 36.7378, longitude: -119.7871, displayName: 'Fresno, California, United States' },
  { name: 'Des Moines', admin1: 'Iowa', country: 'United States', latitude: 41.5868, longitude: -93.625, displayName: 'Des Moines, Iowa, United States' },
];

export async function geocodeLocation(query: string): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.searchParams.set('name', trimmed);
    url.searchParams.set('count', '5');
    url.searchParams.set('language', 'en');
    url.searchParams.set('format', 'json');
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('Geocoding failed');
    const data = (await res.json()) as {
      results?: Array<{
        name: string;
        admin1?: string;
        country?: string;
        latitude: number;
        longitude: number;
      }>;
    };
    if (Array.isArray(data.results) && data.results.length > 0) {
      return data.results.map((r) => ({
        name: r.name,
        admin1: r.admin1,
        country: r.country,
        latitude: r.latitude,
        longitude: r.longitude,
        displayName: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
      }));
    }
  } catch {
    // Fall through to local catalog
  } finally {
    clearTimeout(timer);
  }

  const lower = trimmed.toLowerCase();
  return KNOWN_LOCATIONS.filter(
    (loc) =>
      loc.displayName.toLowerCase().includes(lower) ||
      loc.name.toLowerCase().includes(lower) ||
      (loc.admin1?.toLowerCase().includes(lower) ?? false)
  );
}
