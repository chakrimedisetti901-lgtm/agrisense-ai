import { useMemo, useState } from 'react';
import { Calendar, Eye, PlusCircle, RotateCcw, Search, Trash2 } from 'lucide-react';
import { SEVERITY_LEVELS } from '@shared/constants';
import type { AdvisoryRecord } from '@shared/schemas';
import type { UiDictionary } from '@shared/i18n';
import { LoadingCard, SeverityBadge } from './Badges';

interface HistoryViewProps {
  advisories: AdvisoryRecord[];
  loading: boolean;
  dict: UiDictionary;
  onOpenAdvisory: (id: string) => void;
  onDeleteAdvisory: (id: string) => void;
  onCreateNew: () => void;
  deletingId: string | null;
}

export function HistoryView({
  advisories,
  loading,
  dict,
  onOpenAdvisory,
  onDeleteAdvisory,
  onCreateNew,
  deletingId,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [cropFilter, setCropFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | '7d' | '30d'>('all');

  const cropOptions = useMemo(
    () => Array.from(new Set(advisories.map((a) => a.crop_name))).sort(),
    [advisories]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = Date.now();
    return advisories.filter((a) => {
      if (cropFilter && a.crop_name !== cropFilter) return false;
      if (severityFilter && a.severity_level !== severityFilter) return false;
      if (dateFilter === '7d' && now - new Date(a.created_at).getTime() > 7 * 86400_000) return false;
      if (dateFilter === '30d' && now - new Date(a.created_at).getTime() > 30 * 86400_000) return false;
      if (q) {
        const hay = `${a.crop_name} ${a.growth_stage} ${a.symptoms_text} ${a.ai_response_json.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [advisories, search, cropFilter, severityFilter, dateFilter]);

  function resetFilters() {
    setSearch('');
    setCropFilter('');
    setSeverityFilter('');
    setDateFilter('all');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-charcoal">Advisory History &amp; Saved Plans</h2>
          <p className="text-sm text-slate-600 mt-1">
            Search, filter, review, print to PDF, or continue follow-up chats for past reports.
          </p>
        </div>
        <button type="button" onClick={onCreateNew} className="btn-primary !py-2">
          <PlusCircle className="h-4 w-4" aria-hidden="true" />
          <span>{dict.nav.newAdvisory}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="card-surface p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search crop, symptom, or diagnosis…"
            className="field-input pl-9"
            aria-label="Search advisories"
          />
        </div>

        <select
          value={cropFilter}
          onChange={(e) => setCropFilter(e.target.value)}
          className="field-input"
          aria-label="Filter by crop"
        >
          <option value="">All Crops</option>
          {cropOptions.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="field-input"
          aria-label="Filter by severity"
        >
          <option value="">All Severities</option>
          {SEVERITY_LEVELS.map((s) => (
            <option key={s} value={s}>{dict.severity[s]}</option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as 'all' | '7d' | '30d')}
            className="field-input flex-1"
            aria-label="Filter by date"
          >
            <option value="all">Any Date</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
          <button
            type="button"
            onClick={resetFilters}
            title={dict.actions.resetFilters}
            aria-label={dict.actions.resetFilters}
            className="btn-secondary !px-3 shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <LoadingCard lines={4} />
          <LoadingCard lines={4} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card-surface p-10 text-center space-y-3">
          <p className="text-base font-semibold text-charcoal">{dict.common.noAdvisories}</p>
          <div className="flex justify-center gap-2">
            <button type="button" onClick={resetFilters} className="btn-secondary">
              {dict.actions.resetFilters}
            </button>
            <button type="button" onClick={onCreateNew} className="btn-primary">
              {dict.nav.newAdvisory}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <article key={item.id} className="card-surface p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-charcoal truncate">{item.crop_name}</h3>
                    <SeverityBadge level={item.severity_level} label={dict.severity[item.severity_level]} />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>{item.growth_stage}</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                  </p>
                </div>
                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt={`${item.crop_name} leaf`}
                    className="h-14 w-14 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                )}
              </div>

              <p className="text-sm text-slate-700 line-clamp-3 leading-relaxed flex-1">
                {item.ai_response_json.summary}
              </p>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onOpenAdvisory(item.id)}
                  className="btn-primary !py-2 flex-1"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>{dict.actions.viewReport}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteAdvisory(item.id)}
                  disabled={deletingId === item.id}
                  className="btn-danger !py-2"
                  aria-label={`Delete advisory for ${item.crop_name}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
