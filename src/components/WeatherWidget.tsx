import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CloudRain, Droplets, Thermometer, Wind } from 'lucide-react';
import type { WeatherSnapshot } from '@shared/schemas';
import { FallbackBanner, SprayRatingBadge } from './Badges';

interface WeatherWidgetProps {
  weather: WeatherSnapshot;
  compact?: boolean;
}

export function WeatherWidget({ weather, compact = false }: WeatherWidgetProps) {
  const chartData = weather.daily.map((d, idx) => ({
    day: weather.sprayWindow.slots[idx]?.label.split(',')[0] ?? d.date.slice(5),
    maxTemp: d.tempMaxC,
    minTemp: d.tempMinC,
    rainPct: d.rainProbPct,
    wind: d.windSpeedKmh,
  }));

  return (
    <div className="space-y-4">
      {weather.source === 'fallback' && (
        <FallbackBanner
          title="Estimated Regional Weather"
          message={
            weather.fallbackReason ??
            'Live Open-Meteo weather could not be reached. Showing deterministic seasonal estimates.'
          }
        />
      )}

      {/* Spray Window Highlight Card */}
      <div className="card-surface p-5 border-l-4 border-l-forest">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-charcoal uppercase tracking-wide">
                Best Spraying Window
              </h3>
              <SprayRatingBadge rating={weather.sprayWindow.bestDay.rating} />
            </div>
            <p className="text-lg font-bold text-forest mt-1">
              {weather.sprayWindow.bestDay.label} · {weather.sprayWindow.bestDay.recommendedHours}
            </p>
            <p className="text-sm text-slate-700 mt-1 leading-relaxed">
              {weather.sprayWindow.summary}
            </p>
          </div>
          <div className="flex gap-3 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3 shrink-0">
            <div className="flex items-center gap-1.5">
              <Thermometer className="h-4 w-4 text-amberwarn-600" aria-hidden="true" />
              <span className="font-semibold">{weather.current.temperatureC}°C</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Droplets className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span className="font-semibold">{weather.current.humidityPct}%</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Wind className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <span className="font-semibold">{weather.current.windSpeedKmh} km/h</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CloudRain className="h-4 w-4 text-forest" aria-hidden="true" />
              <span className="font-semibold">{weather.current.rainProbPct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* 7-day Rainfall & Temperature Chart */}
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-charcoal">7-Day Temperature &amp; Rain Chance</h3>
            <p className="text-xs text-slate-600">
              Source: {weather.source === 'open-meteo' ? 'Live Open-Meteo Forecast' : 'Seasonal Fallback Estimate'}
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-leaf/70" /> Rain %
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-0.5 w-3 bg-amberwarn-600" /> Max °C
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-0.5 w-3 bg-forest" /> Min °C
            </span>
          </div>
        </div>

        <div className={compact ? 'h-52 w-full' : 'h-64 w-full'}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis
                yAxisId="temp"
                tick={{ fontSize: 11, fill: '#475569' }}
                unit="°"
                domain={['dataMin - 4', 'dataMax + 4']}
              />
              <YAxis
                yAxisId="rain"
                orientation="right"
                tick={{ fontSize: 11, fill: '#475569' }}
                unit="%"
                domain={[0, 100]}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #CBD5E1',
                  fontSize: '12px',
                  backgroundColor: '#FFFFFF',
                }}
              />
              <Bar yAxisId="rain" dataKey="rainPct" name="Rain Chance (%)" fill="#4CAF50" fillOpacity={0.55} radius={[6, 6, 0, 0]} />
              <Line yAxisId="temp" type="monotone" dataKey="maxTemp" name="Max Temp (°C)" stroke="#D97706" strokeWidth={2.5} dot={{ r: 3 }} />
              <Line yAxisId="temp" type="monotone" dataKey="minTemp" name="Min Temp (°C)" stroke="#1B5E20" strokeWidth={2} dot={{ r: 2.5 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
