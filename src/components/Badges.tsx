import { AlertCircle, CheckCircle2, CloudOff, FlaskConical, Leaf, ShieldAlert, Sprout } from 'lucide-react';
import type { SprayWindowRating } from '@shared/schemas';
import type { SeverityLevel, TreatmentType } from '@shared/constants';

export function SeverityBadge({ level, label }: { level: SeverityLevel; label?: string }) {
  const cfg =
    level === 'High'
      ? { cls: 'bg-alertred-50 text-alertred-700 border-red-200', icon: ShieldAlert }
      : level === 'Moderate'
        ? { cls: 'bg-amberwarn-50 text-amberwarn-700 border-amber-200', icon: AlertCircle }
        : { cls: 'bg-leaf-50 text-forest border-leaf-200', icon: CheckCircle2 };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${cfg.cls}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label ?? level}</span>
    </span>
  );
}

export function SprayRatingBadge({ rating, label }: { rating: SprayWindowRating; label?: string }) {
  const cls =
    rating === 'Optimal'
      ? 'bg-leaf-50 text-forest border-green-200'
      : rating === 'Caution'
        ? 'bg-amberwarn-50 text-amberwarn-700 border-amber-200'
        : 'bg-alertred-50 text-alertred-700 border-red-200';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${cls}`}>
      <span
        className={`h-2 w-2 rounded-full ${
          rating === 'Optimal' ? 'bg-leaf-600' : rating === 'Caution' ? 'bg-amberwarn' : 'bg-alertred'
        }`}
        aria-hidden="true"
      />
      <span>{label ?? rating}</span>
    </span>
  );
}

export function TreatmentTypeBadge({ type }: { type: TreatmentType }) {
  if (type === 'Organic') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-leaf-50 text-forest border border-green-200 px-2 py-0.5 text-xs font-semibold">
        <Leaf className="h-3 w-3" aria-hidden="true" />
        Organic
      </span>
    );
  }
  if (type === 'Biological') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 text-xs font-semibold">
        <Sprout className="h-3 w-3" aria-hidden="true" />
        Biological
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-amberwarn-50 text-amberwarn-700 border border-amber-200 px-2 py-0.5 text-xs font-semibold">
      <FlaskConical className="h-3 w-3" aria-hidden="true" />
      Chemical
    </span>
  );
}

export function FallbackBanner({ title, message }: { title: string; message: string }) {
  return (
    <div
      role="status"
      className="no-print flex items-start gap-3 rounded-xl border border-amber-200 bg-amberwarn-50 px-4 py-3 text-sm text-amber-950"
    >
      <CloudOff className="h-4 w-4 text-amberwarn-700 shrink-0 mt-0.5" aria-hidden="true" />
      <div>
        <p className="font-semibold text-amberwarn-700">{title}</p>
        <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">{message}</p>
      </div>
    </div>
  );
}

export function LoadingCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="card-surface p-5 animate-pulse space-y-3" aria-busy="true">
      <div className="h-4 bg-slate-200 rounded w-1/3" />
      {Array.from({ length: lines }).map((_, idx) => (
        <div key={idx} className={`h-3 bg-slate-100 rounded ${idx === lines - 1 ? 'w-2/3' : 'w-full'}`} />
      ))}
    </div>
  );
}
