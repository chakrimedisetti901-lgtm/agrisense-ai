import {
  AlertTriangle,
  ArrowRight,
  CloudRain,
  FileText,
  Layers,
  PlusCircle,
  Thermometer,
} from 'lucide-react';
import type { AdvisoryRecord, FarmPlot, Profile, WeatherSnapshot } from '@shared/schemas';
import type { UiDictionary } from '@shared/i18n';
import { LoadingCard, SeverityBadge, SprayRatingBadge } from './Badges';
import { WeatherWidget } from './WeatherWidget';
import type { NavRoute } from './AppShell';

interface DashboardViewProps {
  profile: Profile | null;
  plots: FarmPlot[];
  advisories: AdvisoryRecord[];
  weather: WeatherSnapshot | undefined;
  weatherLoading: boolean;
  dict: UiDictionary;
  onNavigate: (route: NavRoute) => void;
  onOpenAdvisory: (id: string) => void;
}

export function DashboardView({
  profile,
  plots,
  advisories,
  weather,
  weatherLoading,
  dict,
  onNavigate,
  onOpenAdvisory,
}: DashboardViewProps) {
  const highAlerts = advisories.filter((a) => a.severity_level === 'High').length;
  const recent = advisories.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Greeting Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-forest to-forest-600 text-white p-6 shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-forest-100">
            {profile?.is_guest ? dict.common.guestBadge : 'Active Farm Workspace'} · {dict.common.offlineFriendly}
          </p>
          <h2 className="text-2xl font-bold leading-tight">
            Welcome, {profile?.full_name.split(' ')[0] ?? 'Grower'}
          </h2>
          <p className="text-sm text-forest-50 leading-relaxed">
            Monitor weather-aware spray windows, review active pest alerts, and generate localized action plans in seconds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('new-advisory')}
          className="inline-flex items-center gap-2 rounded-xl bg-white text-forest font-bold px-5 py-3 text-sm hover:bg-forest-50 transition-colors shadow-sm touch-target shrink-0"
        >
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          <span>{dict.nav.newAdvisory}</span>
        </button>
      </div>

      {/* Numeric KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-semibold uppercase tracking-wide">{dict.kpi.temperature}</span>
            <Thermometer className="h-5 w-5 text-amberwarn-600" aria-hidden="true" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-charcoal mt-2">
            {weather ? `${weather.current.temperatureC}°C` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {weather ? weather.current.condition : 'Fetching forecast…'}
          </p>
        </div>

        <div className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-semibold uppercase tracking-wide">{dict.kpi.rainChance}</span>
            <CloudRain className="h-5 w-5 text-leaf-600" aria-hidden="true" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-charcoal mt-2">
            {weather ? `${weather.current.rainProbPct}%` : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {weather ? `Humidity ${weather.current.humidityPct}%` : 'Checking moisture…'}
          </p>
        </div>

        <div className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-semibold uppercase tracking-wide">{dict.kpi.activeAlerts}</span>
            <AlertTriangle className={`h-5 w-5 ${highAlerts > 0 ? 'text-alertred' : 'text-amberwarn'}`} aria-hidden="true" />
          </div>
          <p className={`text-2xl sm:text-3xl font-bold mt-2 ${highAlerts > 0 ? 'text-alertred' : 'text-charcoal'}`}>
            {highAlerts}
          </p>
          <p className="text-xs text-slate-500 mt-1">High-severity plans</p>
        </div>

        <div className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-semibold uppercase tracking-wide">{dict.kpi.savedPlans}</span>
            <FileText className="h-5 w-5 text-forest" aria-hidden="true" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-charcoal mt-2">{advisories.length}</p>
          <p className="text-xs text-slate-500 mt-1">{plots.length} farm plots saved</p>
        </div>
      </div>

      {/* Main Split: Weather + Recent Advisories */}
      <div className="grid lg:grid-cols-5 gap-6">
        <div className="lg:col-span-3 space-y-4">
          {weatherLoading && !weather ? (
            <LoadingCard lines={6} />
          ) : weather ? (
            <WeatherWidget weather={weather} compact />
          ) : null}
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="card-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-charcoal uppercase tracking-wide">Recent Advisories</h3>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-semibold text-forest hover:underline inline-flex items-center gap-1 min-h-[36px]"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {recent.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-5 text-center space-y-2">
                <p className="text-sm text-slate-600">No advisory plans saved yet.</p>
                <button type="button" onClick={() => onNavigate('new-advisory')} className="btn-primary !py-2">
                  Create your first plan
                </button>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {recent.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onOpenAdvisory(item.id)}
                      className="w-full text-left rounded-xl border border-slate-200 p-3.5 hover:border-forest-200 hover:bg-forest-50/30 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-charcoal truncate">{item.crop_name}</span>
                        <SeverityBadge level={item.severity_level} label={dict.severity[item.severity_level]} />
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{item.ai_response_json.summary}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5">
                        <span>{item.growth_stage}</span>
                        <span>{new Date(item.created_at).toLocaleDateString()}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card-surface p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-forest" aria-hidden="true" />
                <h3 className="text-sm font-bold text-charcoal">Registered Farm Plots</h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-semibold text-forest hover:underline"
              >
                Manage
              </button>
            </div>
            {plots.length === 0 ? (
              <p className="text-xs text-slate-500">Add your plots in Settings for one-tap advisory pre-fill.</p>
            ) : (
              <div className="space-y-2">
                {plots.slice(0, 3).map((plot) => (
                  <div
                    key={plot.id}
                    className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-charcoal truncate">{plot.plot_name}</p>
                      <p className="text-slate-500">{plot.soil_type} · {plot.irrigation_type}</p>
                    </div>
                    <span className="font-semibold text-forest shrink-0">
                      {plot.area_value} {plot.area_unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {weather && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-600">Today spray rating:</span>
                <SprayRatingBadge rating={weather.sprayWindow.currentRating} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
