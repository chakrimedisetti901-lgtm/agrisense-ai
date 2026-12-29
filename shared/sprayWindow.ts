import type { DailyForecast, SprayWindowRating, SprayWindowSlot } from './schemas.js';

export function weatherCodeToCondition(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code === 1 || code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog / Mist';
  if (code >= 51 && code <= 57) return 'Light Drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code >= 66 && code <= 67) return 'Freezing Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain Showers';
  if (code >= 85 && code <= 86) return 'Snow Showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Variable Clouds';
}

export function evaluateSprayDay(day: DailyForecast, isToday = false): SprayWindowSlot {
  let score = 100;
  const reasons: string[] = [];

  // Rainfall penalty (wash-off risk)
  if (day.rainProbPct >= 60 || day.precipitationMm >= 5) {
    score -= 55;
    reasons.push(`High wash-off risk (${Math.round(day.rainProbPct)}% rain chance, ${day.precipitationMm.toFixed(1)} mm)`);
  } else if (day.rainProbPct >= 35 || day.precipitationMm >= 1.5) {
    score -= 28;
    reasons.push(`Moderate rain chance (${Math.round(day.rainProbPct)}%) — allow 4h dry window`);
  } else {
    reasons.push(`Low rain risk (${Math.round(day.rainProbPct)}%)`);
  }

  // Wind drift penalty (ideal foliar spray: 3-15 km/h)
  if (day.windSpeedKmh > 22) {
    score -= 45;
    reasons.push(`Strong winds (${Math.round(day.windSpeedKmh)} km/h) cause spray drift`);
  } else if (day.windSpeedKmh > 15) {
    score -= 20;
    reasons.push(`Breezy conditions (${Math.round(day.windSpeedKmh)} km/h) — spray low & slow`);
  } else if (day.windSpeedKmh >= 3) {
    reasons.push(`Calm spray breeze (${Math.round(day.windSpeedKmh)} km/h)`);
  } else {
    score -= 8;
    reasons.push(`Very calm air (${Math.round(day.windSpeedKmh)} km/h) — watch for inversion`);
  }

  // Humidity assessment (ideal: 40-75%)
  if (day.humidityPct > 85) {
    score -= 18;
    reasons.push(`High humidity (${Math.round(day.humidityPct)}%) slows droplet drying`);
  } else if (day.humidityPct < 30) {
    score -= 22;
    reasons.push(`Low humidity (${Math.round(day.humidityPct)}%) causes fast evaporation`);
  } else {
    reasons.push(`Balanced humidity (${Math.round(day.humidityPct)}%)`);
  }

  // Extreme heat penalty (phytotoxicity / volatilization)
  if (day.tempMaxC >= 37) {
    score -= 18;
    reasons.push(`High peak temp (${Math.round(day.tempMaxC)}°C) — avoid midday spraying`);
  }

  score = Math.max(0, Math.min(100, score));

  let rating: SprayWindowRating = 'Optimal';
  if (score < 45) {
    rating = 'Avoid';
  } else if (score < 75) {
    rating = 'Caution';
  }

  let recommendedHours = '06:00 – 09:30 AM';
  if (rating === 'Avoid') {
    recommendedHours = 'Delay spraying today';
  } else if (day.tempMaxC >= 34) {
    recommendedHours = '05:45 – 08:30 AM or after 05:00 PM';
  } else if (day.humidityPct > 80) {
    recommendedHours = '08:30 – 10:30 AM (after dew dries)';
  }

  const label = isToday ? 'Today' : formatShortDate(day.date);

  return {
    date: day.date,
    label,
    rating,
    score,
    recommendedHours,
    reasons,
  };
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function computeSprayWindow(daily: DailyForecast[]): {
  currentRating: SprayWindowRating;
  bestDay: SprayWindowSlot;
  summary: string;
  slots: SprayWindowSlot[];
} {
  const slots = daily.map((day, idx) => evaluateSprayDay(day, idx === 0));
  const bestDay = slots.reduce((best, slot) => (slot.score > best.score ? slot : best), slots[0]);
  const currentRating = slots[0]?.rating ?? 'Caution';

  let summary: string;
  if (bestDay.rating === 'Optimal') {
    summary =
      bestDay.label === 'Today'
        ? `Optimal spraying conditions today (${bestDay.recommendedHours}). Low wind drift and minimal wash-off risk.`
        : `Best spraying window is ${bestDay.label} (${bestDay.recommendedHours}). Hold off during higher wind or rain days.`;
  } else if (bestDay.rating === 'Caution') {
    summary = `No ideal window this week; ${bestDay.label} offers the safest option (${bestDay.recommendedHours}) with precautions.`;
  } else {
    summary = `Weather is unfavorable for foliar sprays across the next 7 days. Prioritize soil/cultural controls until rain and wind ease.`;
  }

  return { currentRating, bestDay, summary, slots };
}

export function estimateCropAgeDays(plantingDate?: string): number | null {
  if (!plantingDate) return null;
  const parsed = new Date(`${plantingDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const now = new Date();
  const diffMs = now.getTime() - parsed.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return days >= 0 ? days : null;
}

export function toAcres(area: number, unit: 'acres' | 'hectares' | 'sq_meters'): number {
  if (unit === 'hectares') return area * 2.47105;
  if (unit === 'sq_meters') return area / 4046.856;
  return area;
}
