import React, { useState } from 'react';
import { Loader2, Plus, Save, Trash2, UserCheck } from 'lucide-react';
import {
  AREA_UNITS,
  IRRIGATION_TYPES,
  PROFILE_UNITS,
  SOIL_TYPES,
  UI_LANGUAGE_CODES,
} from '@shared/constants';
import type { FarmPlot, Profile } from '@shared/schemas';
import { api, ApiClientError } from '@/lib/api';
import { useToast } from './ToastContext';

interface SettingsViewProps {
  profile: Profile;
  plots: FarmPlot[];
  onProfileUpdated: (profile: Profile) => void;
  onPlotsUpdated: (plots: FarmPlot[]) => void;
  onOpenAuthModal: () => void;
}

const LANG_OPTIONS: Record<(typeof UI_LANGUAGE_CODES)[number], string> = {
  en: 'English',
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  kn: 'Kannada (ಕನ್ನಡ)',
  mr: 'Marathi (मराठी)',
};

export function SettingsView({
  profile,
  plots,
  onProfileUpdated,
  onPlotsUpdated,
  onOpenAuthModal,
}: SettingsViewProps) {
  const { notify } = useToast();

  // Profile state
  const [fullName, setFullName] = useState(profile.full_name);
  const [locationName, setLocationName] = useState(profile.location_name);
  const [latitude, setLatitude] = useState(String(profile.latitude));
  const [longitude, setLongitude] = useState(String(profile.longitude));
  const [farmSize, setFarmSize] = useState(String(profile.farm_size ?? 2));
  const [defaultUnit, setDefaultUnit] = useState<'acres' | 'hectares'>(profile.default_unit);
  const [preferredLanguage, setPreferredLanguage] = useState<Profile['preferred_language']>(
    profile.preferred_language
  );
  const [primarySoilType, setPrimarySoilType] = useState<Profile['primary_soil_type']>(
    profile.primary_soil_type ?? 'Loamy'
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Add plot state
  const [plotName, setPlotName] = useState('');
  const [plotArea, setPlotArea] = useState('1.5');
  const [plotUnit, setPlotUnit] = useState<(typeof AREA_UNITS)[number]>(profile.default_unit);
  const [plotSoil, setPlotSoil] = useState<(typeof SOIL_TYPES)[number]>(profile.primary_soil_type ?? 'Loamy');
  const [plotIrrigation, setPlotIrrigation] = useState<(typeof IRRIGATION_TYPES)[number]>('Drip');
  const [plotPrevCrop, setPlotPrevCrop] = useState('');
  const [addingPlot, setAddingPlot] = useState(false);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        full_name: fullName.trim(),
        location_name: locationName.trim(),
        latitude: Number(latitude),
        longitude: Number(longitude),
        farm_size: Math.max(0.1, Number(farmSize) || 1),
        default_unit: defaultUnit,
        preferred_language: preferredLanguage,
        primary_soil_type: primarySoilType,
      });
      onProfileUpdated(res.profile);
      notify('Farm profile saved!', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to save profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddPlot(e: React.FormEvent) {
    e.preventDefault();
    if (plotName.trim().length < 2) {
      notify('Please enter a plot name.', 'error');
      return;
    }
    setAddingPlot(true);
    try {
      const res = await api.createPlot({
        plot_name: plotName.trim(),
        area_value: Math.max(0.01, Number(plotArea) || 1),
        area_unit: plotUnit,
        soil_type: plotSoil,
        irrigation_type: plotIrrigation,
        previous_crop: plotPrevCrop.trim(),
      });
      onPlotsUpdated(res.plots);
      setPlotName('');
      setPlotPrevCrop('');
      notify('Farm plot added!', 'success');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to add plot.', 'error');
    } finally {
      setAddingPlot(false);
    }
  }

  async function handleDeletePlot(id: string) {
    try {
      await api.deletePlot(id);
      onPlotsUpdated(plots.filter((p) => p.id !== id));
      notify('Farm plot removed.', 'info');
    } catch (err) {
      notify(err instanceof ApiClientError ? err.message : 'Failed to remove plot.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-charcoal">Settings &amp; Farm Plots</h2>
          <p className="text-sm text-slate-600 mt-1">
            Manage your default location, preferred UI language, units, and reusable field plots.
          </p>
        </div>
        <button type="button" onClick={onOpenAuthModal} className="btn-secondary !py-2">
          <UserCheck className="h-4 w-4 text-forest" />
          <span>{profile.is_guest ? 'Upgrade / Sign In' : 'Account Options'}</span>
        </button>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSaveProfile} className="card-surface p-5 sm:p-6 space-y-4">
        <h3 className="text-base font-bold text-charcoal border-b border-slate-100 pb-3">
          Farm Profile &amp; Localization
        </h3>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="prof-name" className="field-label">Full Name</label>
            <input
              id="prof-name"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="prof-loc" className="field-label">Default Location</label>
            <input
              id="prof-loc"
              required
              minLength={2}
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="field-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-lat" className="field-label">Latitude</label>
              <input
                id="prof-lat"
                type="number"
                step="0.0001"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="prof-lon" className="field-label">Longitude</label>
              <input
                id="prof-lon"
                type="number"
                step="0.0001"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="field-input"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-size" className="field-label">Total Farm Size</label>
              <input
                id="prof-size"
                type="number"
                min="0.1"
                step="0.1"
                value={farmSize}
                onChange={(e) => setFarmSize(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="prof-unit" className="field-label">Default Unit</label>
              <select
                id="prof-unit"
                value={defaultUnit}
                onChange={(e) => setDefaultUnit(e.target.value as 'acres' | 'hectares')}
                className="field-input"
              >
                {PROFILE_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="prof-soil" className="field-label">Primary Soil Type</label>
            <select
              id="prof-soil"
              value={primarySoilType}
              onChange={(e) => setPrimarySoilType(e.target.value as Profile['primary_soil_type'])}
              className="field-input"
            >
              {SOIL_TYPES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="prof-lang" className="field-label">Preferred Language (UI Labels)</label>
            <select
              id="prof-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as Profile['preferred_language'])}
              className="field-input"
            >
              {UI_LANGUAGE_CODES.map((code) => (
                <option key={code} value={code}>{LANG_OPTIONS[code]}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={savingProfile} className="btn-primary">
            {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>Save Profile</span>
          </button>
        </div>
      </form>

      {/* Farm Plots Manager */}
      <section className="card-surface p-5 sm:p-6 space-y-5">
        <h3 className="text-base font-bold text-charcoal border-b border-slate-100 pb-3">
          Saved Farm Plots ({plots.length})
        </h3>

        {plots.length === 0 ? (
          <p className="text-sm text-slate-600">No plots saved yet. Add one below for quick pre-fill.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {plots.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-charcoal truncate">{p.plot_name}</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {p.area_value} {p.area_unit} · {p.soil_type} · {p.irrigation_type}
                  </p>
                  {p.previous_crop && (
                    <p className="text-[11px] text-slate-500 mt-1">Previous crop: {p.previous_crop}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeletePlot(p.id)}
                  aria-label={`Delete plot ${p.plot_name}`}
                  className="btn-danger !p-2"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddPlot} className="border-t border-slate-100 pt-4 space-y-3">
          <p className="text-sm font-semibold text-charcoal">Add a New Plot</p>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={plotName}
              onChange={(e) => setPlotName(e.target.value)}
              placeholder="Plot name (e.g., East Well Field)"
              className="field-input"
              aria-label="Plot name"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={plotArea}
                onChange={(e) => setPlotArea(e.target.value)}
                className="field-input w-24"
                aria-label="Plot area"
              />
              <select
                value={plotUnit}
                onChange={(e) => setPlotUnit(e.target.value as (typeof AREA_UNITS)[number])}
                className="field-input flex-1"
                aria-label="Plot unit"
              >
                {AREA_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={plotPrevCrop}
              onChange={(e) => setPlotPrevCrop(e.target.value)}
              placeholder="Previous crop (optional)"
              className="field-input"
              aria-label="Previous crop"
            />
          </div>
          <div className="grid sm:grid-cols-3 gap-3 items-center">
            <select
              value={plotSoil}
              onChange={(e) => setPlotSoil(e.target.value as (typeof SOIL_TYPES)[number])}
              className="field-input"
              aria-label="Plot soil type"
            >
              {SOIL_TYPES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={plotIrrigation}
              onChange={(e) => setPlotIrrigation(e.target.value as (typeof IRRIGATION_TYPES)[number])}
              className="field-input"
              aria-label="Plot irrigation type"
            >
              {IRRIGATION_TYPES.map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
            <button type="submit" disabled={addingPlot} className="btn-primary w-full">
              {addingPlot ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              <span>Add Farm Plot</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
