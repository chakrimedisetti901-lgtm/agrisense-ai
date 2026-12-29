import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquare,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { AdvisoryDetail, AdvisoryMessage } from '@shared/schemas';
import type { UiDictionary } from '@shared/i18n';
import { FallbackBanner, SeverityBadge, SprayRatingBadge, TreatmentTypeBadge } from './Badges';
import { FollowUpChatDrawer } from './FollowUpChatDrawer';

interface AdvisoryReportViewProps {
  advisory: AdvisoryDetail;
  dict: UiDictionary;
  onBack: () => void;
  onDelete: (id: string) => void;
  onMessageAppended: (userMsg: AdvisoryMessage, assistantMsg: AdvisoryMessage) => void;
  deleting?: boolean;
}

interface AccordionSectionProps {
  id: string;
  title: string;
  icon: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  badge?: string;
  children: React.ReactNode;
}

function AccordionSection({ id, title, icon, open, onToggle, badge, children }: AccordionSectionProps) {
  return (
    <section className="card-surface overflow-hidden print-break-avoid">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={id}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-slate-50 transition-colors touch-target"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-forest shrink-0">{icon}</span>
          <h3 className="text-sm sm:text-base font-bold text-charcoal truncate">{title}</h3>
          {badge && (
            <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-xs font-semibold">
              {badge}
            </span>
          )}
        </div>
        <span className="no-print text-slate-500 shrink-0">
          {open ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </span>
      </button>
      <div id={id} className={`${open ? 'block' : 'hidden'} print-expand px-5 pb-5 border-t border-slate-100 pt-4`}>
        {children}
      </div>
    </section>
  );
}

export function AdvisoryReportView({
  advisory,
  dict,
  onBack,
  onDelete,
  onMessageAppended,
  deleting = false,
}: AdvisoryReportViewProps) {
  const ai = advisory.ai_response_json;
  const weather = advisory.weather_snapshot_json;
  const meta = (advisory.input_meta_json ?? {}) as Record<string, unknown>;
  const [chatOpen, setChatOpen] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    causes: true,
    actions: true,
    treatments: true,
    nutrients: true,
    checklist: true,
    escalate: true,
  });

  function toggleSection(key: string) {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="btn-secondary !py-2">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setChatOpen(true)} className="btn-primary !py-2">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            <span>
              {dict.actions.followUpChat}
              {advisory.messages.length > 0 ? ` (${advisory.messages.length})` : ''}
            </span>
          </button>
          <button type="button" onClick={handlePrint} className="btn-secondary !py-2">
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>{dict.actions.printPlan}</span>
          </button>
          <button
            type="button"
            onClick={() => onDelete(advisory.id)}
            disabled={deleting}
            className="btn-danger !py-2"
            aria-label="Delete advisory plan"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{dict.actions.delete}</span>
          </button>
        </div>
      </div>

      {ai.source === 'fallback' && (
        <FallbackBanner
          title={dict.common.fallbackBannerTitle}
          message={
            ai.fallback_reason ??
            'Generated using local agronomic rules. Set GEMINI_API_KEY or OPENAI_API_KEY on the server to enable live LLM synthesis.'
          }
        />
      )}

      {/* Report Header & Summary */}
      <article className="card-surface p-6 space-y-4 print-break-avoid">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge
                level={advisory.severity_level}
                label={`${dict.severity[advisory.severity_level]} Severity`}
              />
              <SprayRatingBadge rating={weather.sprayWindow.bestDay.rating} label={`Spray: ${weather.sprayWindow.bestDay.label}`} />
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {new Date(advisory.created_at).toLocaleString()}
              </span>
            </div>
            <h2 className="text-2xl font-bold text-charcoal">
              {advisory.crop_name} — <span className="text-forest">{advisory.growth_stage}</span>
            </h2>
            <p className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
              {meta.locationName ? <span>Location: {String(meta.locationName)}</span> : null}
              {meta.plotArea ? <span>Plot: {String(meta.plotArea)} {String(meta.areaUnit ?? 'acres')}</span> : null}
              {meta.soilType ? <span>Soil: {String(meta.soilType)}</span> : null}
              {meta.irrigationType ? <span>Irrigation: {String(meta.irrigationType)}</span> : null}
              {meta.treatmentPreference ? <span>Preference: {String(meta.treatmentPreference)}</span> : null}
            </p>
          </div>
          {advisory.image_url && (
            <div className="shrink-0">
              <img
                src={advisory.image_url}
                alt={`Uploaded leaf photo for ${advisory.crop_name}`}
                className="h-24 w-24 sm:h-28 sm:w-28 rounded-xl object-cover border border-slate-200 shadow-sm"
              />
            </div>
          )}
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
            {dict.sections.summary}
          </h3>
          <p className="text-sm sm:text-base text-charcoal leading-relaxed">{ai.summary}</p>
        </div>

        {/* Reported Symptoms */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
          <p className="text-xs font-semibold text-slate-600 mb-1">Field Observation</p>
          <p className="text-sm text-slate-800 leading-relaxed">{advisory.symptoms_text}</p>
          {Array.isArray(meta.symptomCategory) && meta.symptomCategory.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {(meta.symptomCategory as string[]).map((cat) => (
                <span key={cat} className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                  {cat}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Weather Snapshot Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-forest-50 border border-forest-100 p-3">
            <p className="text-[11px] font-medium text-slate-600">Temperature</p>
            <p className="text-lg font-bold text-charcoal">{weather.current.temperatureC}°C</p>
          </div>
          <div className="rounded-xl bg-forest-50 border border-forest-100 p-3">
            <p className="text-[11px] font-medium text-slate-600">Humidity</p>
            <p className="text-lg font-bold text-charcoal">{weather.current.humidityPct}%</p>
          </div>
          <div className="rounded-xl bg-forest-50 border border-forest-100 p-3">
            <p className="text-[11px] font-medium text-slate-600">Wind Speed</p>
            <p className="text-lg font-bold text-charcoal">{weather.current.windSpeedKmh} km/h</p>
          </div>
          <div className="rounded-xl bg-forest-50 border border-forest-100 p-3">
            <p className="text-[11px] font-medium text-slate-600">Rain Chance</p>
            <p className="text-lg font-bold text-charcoal">{weather.current.rainProbPct}%</p>
          </div>
        </div>
      </article>

      {/* Accordion Sections */}
      <div className="space-y-4">
        <AccordionSection
          id="sec-causes"
          title={dict.sections.likelyCauses}
          icon={<AlertTriangle className="h-5 w-5" />}
          badge={String(ai.likely_causes.length)}
          open={openSections.causes}
          onToggle={() => toggleSection('causes')}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {ai.likely_causes.map((cause, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-charcoal">{cause.name}</p>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold border ${
                      cause.confidence === 'High'
                        ? 'bg-alertred-50 text-alertred-700 border-red-200'
                        : cause.confidence === 'Medium'
                          ? 'bg-amberwarn-50 text-amberwarn-700 border-amber-200'
                          : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {cause.confidence}
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{cause.reasoning}</p>
              </div>
            ))}
          </div>
        </AccordionSection>

        <AccordionSection
          id="sec-actions"
          title={dict.sections.immediateActions}
          icon={<CheckSquare className="h-5 w-5" />}
          badge={String(ai.immediate_actions.length)}
          open={openSections.actions}
          onToggle={() => toggleSection('actions')}
        >
          <ol className="space-y-2.5">
            {ai.immediate_actions.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="h-6 w-6 rounded-full bg-forest text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <p className="text-sm text-slate-800 leading-relaxed">{step}</p>
              </li>
            ))}
          </ol>
        </AccordionSection>

        <AccordionSection
          id="sec-treatments"
          title={dict.sections.treatments}
          icon={<ShieldCheck className="h-5 w-5" />}
          badge={String(ai.treatment_options.length)}
          open={openSections.treatments}
          onToggle={() => toggleSection('treatments')}
        >
          <div className="space-y-3">
            {ai.treatment_options.map((opt, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 p-4 space-y-2 bg-white hover:border-forest-200 transition-colors"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <TreatmentTypeBadge type={opt.type} />
                  <p className="text-sm font-bold text-charcoal">{opt.product_or_practice}</p>
                </div>
                <dl className="grid sm:grid-cols-3 gap-3 text-xs pt-1">
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <dt className="font-semibold text-slate-600 mb-0.5">Dosage Range</dt>
                    <dd className="text-slate-800 leading-snug">{opt.dosage_guidance}</dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2.5">
                    <dt className="font-semibold text-slate-600 mb-0.5">Timing Notes</dt>
                    <dd className="text-slate-800 leading-snug">{opt.timing_notes}</dd>
                  </div>
                  <div className="rounded-lg bg-amberwarn-50/60 border border-amber-100 p-2.5">
                    <dt className="font-semibold text-amberwarn-700 mb-0.5">Safety / Pre-Harvest Interval</dt>
                    <dd className="text-amber-950 leading-snug">{opt.safety_interval}</dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </AccordionSection>

        {ai.nutrient_focus && ai.nutrient_focus.length > 0 && (
          <AccordionSection
            id="sec-nutrients"
            title={dict.sections.nutrientComparison}
            icon={<CalendarCheck className="h-5 w-5" />}
            open={openSections.nutrients}
            onToggle={() => toggleSection('nutrients')}
          >
            <p className="text-xs text-slate-600 mb-3">
              Relative crop-and-soil target demand index vs. typical baseline (confirm exact rates with a soil test).
            </p>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ai.nutrient_focus} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="nutrient" tick={{ fontSize: 11, fill: '#334155' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #CBD5E1',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="typicalBaseline" name="Typical Baseline" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="recommended" name="Recommended Focus" fill="#1B5E20" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </AccordionSection>
        )}

        <AccordionSection
          id="sec-checklist"
          title={dict.sections.preventiveChecklist}
          icon={<CheckSquare className="h-5 w-5" />}
          open={openSections.checklist}
          onToggle={() => toggleSection('checklist')}
        >
          <ul className="space-y-2">
            {ai.preventive_checklist.map((item, idx) => {
              const checked = Boolean(checkedItems[idx]);
              return (
                <li key={idx}>
                  <label className="flex items-start gap-3 rounded-xl px-2.5 py-2 hover:bg-slate-50 cursor-pointer transition-colors min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      className="mt-0.5 h-5 w-5 rounded border-slate-300 text-forest focus:ring-forest"
                    />
                    <span className={`text-sm leading-relaxed ${checked ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                      {item}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </AccordionSection>

        <AccordionSection
          id="sec-escalate"
          title={dict.sections.whenToEscalate}
          icon={<ShieldAlert className="h-5 w-5 text-alertred" />}
          open={openSections.escalate}
          onToggle={() => toggleSection('escalate')}
        >
          <div className="rounded-xl bg-alertred-50 border border-red-200 p-4 text-sm text-red-950 leading-relaxed">
            {ai.when_to_escalate}
          </div>
          {ai.safety_disclaimer && (
            <p className="text-xs text-slate-600 mt-3 leading-relaxed border-t border-slate-100 pt-3">
              {ai.safety_disclaimer}
            </p>
          )}
        </AccordionSection>
      </div>

      <FollowUpChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        advisory={advisory}
        onMessageAppended={onMessageAppended}
      />
    </div>
  );
}
