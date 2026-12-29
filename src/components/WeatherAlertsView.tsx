import { useState } from 'react';
import { AlertTriangle, CloudRain, Droplets, Loader2, RefreshCw, Search, Wind } from 'lucide-react';
import type { WeatherSnapshot } from '@shared/schemas';
import { api, type GeocodeItem } from '@/lib/api';
import { LoadingCard, SprayRatingBadge } from './Badges';
import { WeatherWidget } from './WeatherWidget';
import { useToast } from './ToastContext';

interface WeatherAlertsViewProps {
  defaultLocation: { name: string; lat: number; lon: number };
  weather: WeatherSnapshot | undefined;
  loading: boolean;
  onLocationChange: (loc: { name: string; lat: number; lon: number }) => void;
  onRefresh: () => void;
}

export function WeatherAlertsView({
  defaultLocation,
  weather,
  loading,
  onLocationChange,
  onRefresh,
}: WeatherAlertsViewProps) {
  const [query, setQuery] = useState(defaultLocation.name);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<GeocodeItem[]>([]);
  const { notify } = useToast();

  async function handleSearch() {
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await api.geocode(query);
      setResults(res.results);
      if (res.results.length === 0) {
        notify('No matching locations found.', 'info');
      }
    } catch {
      notify('Could not search locations right now.', 'error');
    } finally {
      setSearching(false);
    }
  }

  const alerts: Array<{ title: string; level: 'high' | 'warn'; detail: string }> = [];
  if (weather) {
    const heavyRain = weather.daily.find((d) => d.rainProbPct >= 60);
    if (heavyRain) {
      alerts.push({
        title: 'Heavy Rainfall / Wash-Off Risk',
        level: 'high',
        detail: `${heavyRain.date}: ${heavyRain.rainProbPct}% rain probability (${heavyRain.precipitationMm} mm). Hold foliar sprays and verify field drainage channels.`,
      });
    }
    const highWind = weather.daily.find((d) => d.windSpeedKmh > 20);
    if (highWind) {
      alerts.push({
        title: 'High Wind Drift Alert',
        level: 'warn',
        detail: `${highWind.date}: Peak winds around ${highWind.windSpeedKmh} km/h increase off-target chemical drift risk.`,
      });
    }
    const fungalRisk = weather.daily.find((d) => d.humidityPct >= 80 && d.tempMaxC >= 24 && d.tempMaxC <= 34);
    if (fungalRisk) {
      alerts.push({
        title: 'Fungal Disease Pressure Window',
        level: 'warn',
        detail: `${fungalRisk.date}: Warm temperatures with ${fungalRisk.humidityPct}% humidity favor leaf spots, blight, and mildew. Scout lower canopies early morning.`,
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-charcoal">Weather &amp; Spray Alerts</h2>
          <p className="text-sm text-slate-600 mt-1">
            7-day localized forecast and computed spray windows based on wind, humidity, heat, and rain.
          </p>
        </div>
        <button type="button" onClick={onRefresh} disabled={loading} className="btn-secondary !py-2">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Location Switcher */}
      <div className="card-surface p-4 space-y-2">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearch();
                }
              }}
              placeholder="Search village, district, or city…"
              className="field-input pl-9"
              aria-label="Search weather location"
            />
          </div>
          <button type="button" onClick={() => void handleSearch()} disabled={searching} className="btn-primary shrink-0">
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>Check Forecast</span>
          </button>
        </div>
        {results.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 space-y-1">
            {results.map((r, idx) => (
              <button
                key={`${r.latitude}-${r.longitude}-${idx}`}
                type="button"
                onClick={() => {
                  onLocationChange({ name: r.displayName, lat: r.latitude, lon: r.longitude });
                  setQuery(r.displayName);
                  setResults([]);
                  notify(`Weather updated for ${r.displayName}`, 'success');
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-white hover:text-forest flex items-center justify-between min-h-[40px]"
              >
                <span className="font-medium">{r.displayName}</span>
                <span className="text-slate-500">{r.latitude.toFixed(2)}, {r.longitude.toFixed(2)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Field Alerts */}
      {alerts.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {alerts.map((a, idx) => (
            <div
              key={idx}
              className={`rounded-2xl border p-4 flex items-start gap-3 ${
                a.level === 'high'
                  ? 'bg-alertred-50 border-red-200 text-red-950'
                  : 'bg-amberwarn-50 border-amber-200 text-amber-950'
              }`}
            >
              <AlertTriangle
                className={`h-5 w-5 shrink-0 mt-0.5 ${a.level === 'high' ? 'text-alertred' : 'text-amberwarn-600'}`}
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-bold">{a.title}</p>
                <p className="text-xs mt-1 leading-relaxed">{a.detail}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {loading && !weather ? (
        <LoadingCard lines={7} />
      ) : weather ? (
        <>
          <WeatherWidget weather={weather} />

          {/* 7-Day Spray Window Table / Cards */}
          <div className="card-surface p-5 space-y-4">
            <h3 className="text-base font-bold text-charcoal">Daily Spray Suitability Breakdown</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {weather.daily.map((day, idx) => {
                const slot = weather.sprayWindow.slots[idx];
                return (
                  <div
                    key={day.date}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-charcoal">{slot.label}</p>
                        <p className="text-xs text-slate-500">{day.condition} · {day.tempMinC}° – {day.tempMaxC}°C</p>
                      </div>
                      <SprayRatingBadge rating={slot.rating} label={`${slot.rating} (${slot.score})`} />
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1">
                        <CloudRain className="h-3.5 w-3.5 text-forest" /> {day.rainProbPct}% ({day.precipitationMm} mm)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Droplets className="h-3.5 w-3.5 text-sky-600" /> {day.humidityPct}% RH
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Wind className="h-3.5 w-3.5 text-slate-500" /> {day.windSpeedKmh} km/h
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-forest">{slot.recommendedHours}</p>
                    <ul className="text-[11px] text-slate-600 space-y-0.5 list-disc pl-4">
                      {slot.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
