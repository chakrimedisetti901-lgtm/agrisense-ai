import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  AREA_UNITS,
  BUDGET_TIERS,
  COMMON_CROPS,
  GROWTH_STAGES,
  IRRIGATION_TYPES,
  LANGUAGE_CODE_TO_NAME,
  RESPONSE_LANGUAGES,
  SEASONS,
  SOIL_TYPES,
  SYMPTOM_CATEGORIES,
  TREATMENT_PREFERENCES,
} from '@shared/constants';
import type {
  AdvisoryDetail,
  FarmPlot,
  LeafImagePayload,
  Profile,
} from '@shared/schemas';
import type { SymptomCategory } from '@shared/constants';
import { estimateCropAgeDays } from '@shared/sprayWindow';
import { api, ApiClientError, type GeocodeItem } from '@/lib/api';
import { formatBytes, processLeafImageFile } from '@/lib/imageUtils';
import { useToast } from './ToastContext';

interface NewAdvisoryFormProps {
  profile: Profile | null;
  plots: FarmPlot[];
  onGenerated: (detail: AdvisoryDetail) => void;
}

export function NewAdvisoryForm({ profile, plots, onGenerated }: NewAdvisoryFormProps) {
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // A. Location & Plot Parameters
  const [selectedPlotId, setSelectedPlotId] = useState<string>('');
  const [locationName, setLocationName] = useState(profile?.location_name || 'Warangal, Telangana');
  const [latitude, setLatitude] = useState<number>(profile?.latitude ?? 17.9689);
  const [longitude, setLongitude] = useState<number>(profile?.longitude ?? 79.5941);
  const [plotArea, setPlotArea] = useState<string>('1');
  const [areaUnit, setAreaUnit] = useState<'acres' | 'hectares' | 'sq_meters'>(
    profile?.default_unit ?? 'acres'
  );
  const [soilType, setSoilType] = useState<(typeof SOIL_TYPES)[number]>(
    profile?.primary_soil_type ?? 'Loamy'
  );
  const [irrigationType, setIrrigationType] = useState<(typeof IRRIGATION_TYPES)[number]>('Drip');

  // B. Crop & Condition Details
  const [cropName, setCropName] = useState('');
  const [cropSuggestionsOpen, setCropSuggestionsOpen] = useState(false);
  const [growthStage, setGrowthStage] = useState<(typeof GROWTH_STAGES)[number]>('Vegetative');
  const [plantingDate, setPlantingDate] = useState('');
  const [previousCrop, setPreviousCrop] = useState('');
  const [season, setSeason] = useState<(typeof SEASONS)[number]>('Kharif (Monsoon)');
  const [symptomCategory, setSymptomCategory] = useState<SymptomCategory[]>([]);
  const [symptomsDescription, setSymptomsDescription] = useState('');
  const [leafImage, setLeafImage] = useState<LeafImagePayload | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  // C. Advisory Preferences
  const [treatmentPreference, setTreatmentPreference] = useState<(typeof TREATMENT_PREFERENCES)[number]>(
    'Integrated (Balanced)'
  );
  const [responseLanguage, setResponseLanguage] = useState<(typeof RESPONSE_LANGUAGES)[number]>(
    profile?.preferred_language ? LANGUAGE_CODE_TO_NAME[profile.preferred_language] : 'English'
  );
  const [budgetTier, setBudgetTier] = useState<(typeof BUDGET_TIERS)[number]>('Low-Cost / Smallholder');

  // UI state
  const [locLoading, setLocLoading] = useState(false);
  const [geoResults, setGeoResults] = useState<GeocodeItem[]>([]);
  const [geoSearching, setGeoSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const filteredCrops = useMemo(() => {
    const q = cropName.trim().toLowerCase();
    if (!q) return [...COMMON_CROPS];
    return COMMON_CROPS.filter((c) => c.toLowerCase().includes(q));
  }, [cropName]);

  const cropAge = useMemo(() => estimateCropAgeDays(plantingDate), [plantingDate]);

  function handleSelectPlot(plotId: string) {
    setSelectedPlotId(plotId);
    const found = plots.find((p) => p.id === plotId);
    if (!found) return;
    setPlotArea(String(found.area_value));
    setAreaUnit(found.area_unit);
    setSoilType(found.soil_type);
    setIrrigationType(found.irrigation_type);
    if (found.previous_crop) setPreviousCrop(found.previous_crop);
    notify(`Loaded parameters from "${found.plot_name}"`, 'info');
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      notify('Geolocation is not supported in this browser.', 'error');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(4)));
        setLongitude(Number(pos.coords.longitude.toFixed(4)));
        if (locationName.trim().length < 2) {
          setLocationName(`GPS Field (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`);
        }
        setLocLoading(false);
        notify('GPS coordinates captured from your device.', 'success');
      },
      () => {
        setLocLoading(false);
        notify('Could not access GPS location. You can type your village/district instead.', 'error');
      },
      { timeout: 8000 }
    );
  }

  async function handleGeocodeSearch() {
    if (locationName.trim().length < 2) return;
    setGeoSearching(true);
    try {
      const res = await api.geocode(locationName);
      setGeoResults(res.results);
      if (res.results.length === 0) {
        notify('No matching place found — you can still enter coordinates manually.', 'info');
      }
    } catch {
      notify('Location lookup unavailable right now.', 'error');
    } finally {
      setGeoSearching(false);
    }
  }

  function toggleSymptom(cat: SymptomCategory) {
    setSymptomCategory((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat]
    );
  }

  async function handleFileSelection(file: File | null | undefined) {
    if (!file) return;
    setUploadingImg(true);
    setFieldErrors((prev) => ({ ...prev, leafImage: '' }));
    try {
      const processed = await processLeafImageFile(file);
      setLeafImage(processed);
      notify(`Leaf photo ready (${formatBytes(processed.sizeBytes)})`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid image file.';
      setFieldErrors((prev) => ({ ...prev, leafImage: msg }));
      notify(msg, 'error');
    } finally {
      setUploadingImg(false);
    }
  }

  function validateClient(): boolean {
    const errors: Record<string, string> = {};
    if (locationName.trim().length < 2) {
      errors.locationName = 'Please enter a village, district, or city name (min 2 chars).';
    }
    const parsedArea = Number(plotArea);
    if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
      errors.plotArea = 'Plot area must be greater than 0.';
    }
    if (cropName.trim().length < 2) {
      errors.cropName = 'Please select or type your crop name.';
    }
    if (symptomsDescription.trim().length < 10) {
      errors.symptomsDescription = 'Please describe field observations in at least 10 characters.';
    }
    if (symptomsDescription.trim().length > 1500) {
      errors.symptomsDescription = 'Description cannot exceed 1500 characters.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validateClient()) {
      notify('Please fix the highlighted fields before generating your advisory.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const detail = await api.generateAdvisory({
        plotId: selectedPlotId || null,
        locationName: locationName.trim(),
        latitude,
        longitude,
        plotArea: Number(plotArea),
        areaUnit,
        soilType,
        irrigationType,
        cropName: cropName.trim(),
        growthStage,
        plantingDate: plantingDate || '',
        previousCrop: previousCrop.trim(),
        season,
        symptomCategory,
        symptomsDescription: symptomsDescription.trim(),
        leafImage,
        treatmentPreference,
        responseLanguage,
        budgetTier,
      });
      notify(`Advisory report generated for ${detail.crop_name}!`, 'success');
      onGenerated(detail);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Failed to generate advisory report.';
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div>
        <h2 className="text-2xl font-bold text-charcoal">New Crop Advisory</h2>
        <p className="text-sm text-slate-600 mt-1">
          Combine field parameters, symptoms, optional leaf photos, and live weather to build a localized action plan.
        </p>
      </div>

      {/* Section A: Location & Plot Parameters */}
      <section className="card-surface p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-charcoal">A. Location &amp; Plot Parameters</h3>
            <p className="text-xs text-slate-500">Used to pull 7-day weather forecasts and scale spray volumes.</p>
          </div>
          {plots.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="quick-plot" className="text-xs font-medium text-slate-600">Saved plot:</label>
              <select
                id="quick-plot"
                value={selectedPlotId}
                onChange={(e) => handleSelectPlot(e.target.value)}
                className="field-input !py-1.5 !min-h-[40px] !w-auto text-xs"
              >
                <option value="">Custom entry</option>
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.plot_name} ({p.area_value} {p.area_unit})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="locationName" className="field-label">
              Village, District, or City <span className="text-alertred">*</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <MapPin className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  id="locationName"
                  type="text"
                  required
                  value={locationName}
                  onChange={(e) => {
                    setLocationName(e.target.value);
                    setFieldErrors((p) => ({ ...p, locationName: '' }));
                  }}
                  placeholder="e.g., Guntur, Andhra Pradesh"
                  className="field-input pl-9"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleGeocodeSearch()}
                disabled={geoSearching}
                className="btn-secondary shrink-0"
              >
                {geoSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span>Find</span>
              </button>
              <button
                type="button"
                onClick={handleUseMyLocation}
                disabled={locLoading}
                className="btn-secondary shrink-0"
              >
                {locLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4 text-forest" />}
                <span>Use My Location</span>
              </button>
            </div>
            {fieldErrors.locationName && (
              <p className="text-xs text-alertred-700 mt-1">{fieldErrors.locationName}</p>
            )}
            {geoResults.length > 0 && (
              <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 space-y-1">
                {geoResults.map((r, i) => (
                  <button
                    key={`${r.latitude}-${r.longitude}-${i}`}
                    type="button"
                    onClick={() => {
                      setLocationName(r.displayName);
                      setLatitude(Number(r.latitude.toFixed(4)));
                      setLongitude(Number(r.longitude.toFixed(4)));
                      setGeoResults([]);
                      notify(`Location set to ${r.displayName}`, 'success');
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs hover:bg-white hover:text-forest transition-colors flex items-center justify-between min-h-[40px]"
                  >
                    <span className="font-medium">{r.displayName}</span>
                    <span className="text-slate-500">{r.latitude.toFixed(2)}, {r.longitude.toFixed(2)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="latitude" className="field-label">Latitude</label>
              <input
                id="latitude"
                type="number"
                step="0.0001"
                value={latitude}
                onChange={(e) => setLatitude(Number(e.target.value))}
                className="field-input"
              />
            </div>
            <div>
              <label htmlFor="longitude" className="field-label">Longitude</label>
              <input
                id="longitude"
                type="number"
                step="0.0001"
                value={longitude}
                onChange={(e) => setLongitude(Number(e.target.value))}
                className="field-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="plotArea" className="field-label">
                Plot Area <span className="text-alertred">*</span>
              </label>
              <input
                id="plotArea"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={plotArea}
                onChange={(e) => {
                  setPlotArea(e.target.value);
                  setFieldErrors((p) => ({ ...p, plotArea: '' }));
                }}
                className="field-input"
              />
              {fieldErrors.plotArea && (
                <p className="text-xs text-alertred-700 mt-1">{fieldErrors.plotArea}</p>
              )}
            </div>
            <div>
              <label htmlFor="areaUnit" className="field-label">Area Unit</label>
              <select
                id="areaUnit"
                value={areaUnit}
                onChange={(e) => setAreaUnit(e.target.value as (typeof AREA_UNITS)[number])}
                className="field-input"
              >
                <option value="acres">Acres</option>
                <option value="hectares">Hectares</option>
                <option value="sq_meters">Sq. Meters</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="soilType" className="field-label">
              Soil Type <span className="text-alertred">*</span>
            </label>
            <select
              id="soilType"
              value={soilType}
              onChange={(e) => setSoilType(e.target.value as (typeof SOIL_TYPES)[number])}
              className="field-input"
            >
              {SOIL_TYPES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="irrigationType" className="field-label">
              Irrigation Type <span className="text-alertred">*</span>
            </label>
            <select
              id="irrigationType"
              value={irrigationType}
              onChange={(e) => setIrrigationType(e.target.value as (typeof IRRIGATION_TYPES)[number])}
              className="field-input"
            >
              {IRRIGATION_TYPES.map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Section B: Crop & Condition Details */}
      <section className="card-surface p-5 sm:p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-charcoal">B. Crop &amp; Condition Details</h3>
          <p className="text-xs text-slate-500">Describe symptoms or upload a clear leaf/stem photo (optional).</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="relative">
            <label htmlFor="cropName" className="field-label">
              Crop Name <span className="text-alertred">*</span>
            </label>
            <input
              id="cropName"
              type="text"
              required
              value={cropName}
              onFocus={() => setCropSuggestionsOpen(true)}
              onBlur={() => window.setTimeout(() => setCropSuggestionsOpen(false), 180)}
              onChange={(e) => {
                setCropName(e.target.value);
                setCropSuggestionsOpen(true);
                setFieldErrors((p) => ({ ...p, cropName: '' }));
              }}
              placeholder="Search or type crop (e.g., Rice / Paddy)"
              className="field-input"
              autoComplete="off"
            />
            {fieldErrors.cropName && (
              <p className="text-xs text-alertred-700 mt-1">{fieldErrors.cropName}</p>
            )}
            {cropSuggestionsOpen && filteredCrops.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-elevated py-1">
                {filteredCrops.map((crop) => (
                  <li key={crop}>
                    <button
                      type="button"
                      onMouseDown={() => {
                        setCropName(crop);
                        setCropSuggestionsOpen(false);
                        setFieldErrors((p) => ({ ...p, cropName: '' }));
                      }}
                      className="w-full text-left px-3.5 py-2.5 text-sm hover:bg-forest-50 hover:text-forest transition-colors min-h-[40px]"
                    >
                      {crop}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label htmlFor="growthStage" className="field-label">
              Growth Stage <span className="text-alertred">*</span>
            </label>
            <select
              id="growthStage"
              value={growthStage}
              onChange={(e) => setGrowthStage(e.target.value as (typeof GROWTH_STAGES)[number])}
              className="field-input"
            >
              {GROWTH_STAGES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="plantingDate" className="field-label">
              Planting Date <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="plantingDate"
              type="date"
              value={plantingDate}
              onChange={(e) => setPlantingDate(e.target.value)}
              className="field-input"
            />
            {cropAge !== null && (
              <p className="text-xs text-forest font-medium mt-1">
                Estimated crop age: ~{cropAge} days after planting
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="season" className="field-label">Season</label>
              <select
                id="season"
                value={season}
                onChange={(e) => setSeason(e.target.value as (typeof SEASONS)[number])}
                className="field-input"
              >
                {SEASONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="previousCrop" className="field-label">Previous Crop</label>
              <input
                id="previousCrop"
                type="text"
                value={previousCrop}
                onChange={(e) => setPreviousCrop(e.target.value)}
                placeholder="e.g., Groundnut"
                className="field-input"
              />
            </div>
          </div>
        </div>

        {/* Symptom Category Multi-select */}
        <div>
          <p className="field-label">Observed Symptom Categories</p>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {SYMPTOM_CATEGORIES.map((cat) => {
              const checked = symptomCategory.includes(cat);
              return (
                <label
                  key={cat}
                  className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer transition-colors min-h-[44px] ${
                    checked
                      ? 'border-forest bg-forest-50 text-forest font-medium'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSymptom(cat)}
                    className="h-4 w-4 rounded border-slate-300 text-forest focus:ring-forest"
                  />
                  <span>{cat}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Symptoms Description */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="symptomsDescription" className="field-label !mb-0">
              Field Observations &amp; Recent Applications <span className="text-alertred">*</span>
            </label>
            <span className={`text-xs ${symptomsDescription.length < 10 ? 'text-slate-500' : 'text-forest font-medium'}`}>
              {symptomsDescription.length}/1500
            </span>
          </div>
          <textarea
            id="symptomsDescription"
            required
            rows={4}
            maxLength={1500}
            value={symptomsDescription}
            onChange={(e) => {
              setSymptomsDescription(e.target.value);
              setFieldErrors((p) => ({ ...p, symptomsDescription: '' }));
            }}
            placeholder="Describe where symptoms started (older vs. new leaves, patchy vs. whole plot), percentage of plants affected, and any fertilizers/pesticides applied in the last 2 weeks…"
            className="field-input resize-y"
          />
          {fieldErrors.symptomsDescription && (
            <p className="text-xs text-alertred-700 mt-1">{fieldErrors.symptomsDescription}</p>
          )}
        </div>

        {/* Photo-Assisted Pest & Disease Check */}
        <div>
          <p className="field-label">
            Leaf / Stem Photo <span className="text-slate-400 font-normal">(optional · JPEG/PNG/WebP · max 5 MB)</span>
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              void handleFileSelection(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          {!leafImage ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleFileSelection(e.dataTransfer.files?.[0]);
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                dragActive ? 'border-forest bg-forest-50' : 'border-slate-300 bg-slate-50 hover:border-forest-200'
              }`}
            >
              {uploadingImg ? (
                <div className="flex flex-col items-center gap-2 text-sm text-forest">
                  <Loader2 className="h-7 w-7 animate-spin" />
                  <span>Optimizing photo for upload…</span>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="mx-auto h-12 w-12 rounded-full bg-forest-50 text-forest flex items-center justify-center">
                    <Camera className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-charcoal">
                      Drag and drop a leaf photo here, or capture on mobile
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Large images are automatically compressed for low-bandwidth field connections.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-secondary !py-2"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>Choose Photo / Camera</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-forest-200 bg-forest-50/50 p-4 flex items-center gap-4">
              <img
                src={leafImage.dataUrl}
                alt="Selected leaf preview"
                className="h-20 w-20 rounded-xl object-cover border border-slate-200 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-forest">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">{leafImage.fileName || 'Leaf photo attached'}</span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {leafImage.mimeType} · {formatBytes(leafImage.sizeBytes)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLeafImage(null)}
                className="btn-danger !py-2 !px-3"
                aria-label="Remove uploaded image"
              >
                <X className="h-4 w-4" />
                <span className="hidden sm:inline">Remove</span>
              </button>
            </div>
          )}
          {fieldErrors.leafImage && (
            <p className="text-xs text-alertred-700 mt-1">{fieldErrors.leafImage}</p>
          )}
        </div>
      </section>

      {/* Section C: Advisory Preferences & AI Behavior */}
      <section className="card-surface p-5 sm:p-6 space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-charcoal">C. Advisory Preferences</h3>
          <p className="text-xs text-slate-500">
            Safety guardrails (no banned pesticides, PPE reminders, PHI intervals, extension officer disclaimer) are always enforced server-side.
          </p>
        </div>

        <div>
          <p className="field-label">Treatment Approach</p>
          <div className="grid sm:grid-cols-3 gap-3">
            {TREATMENT_PREFERENCES.map((pref) => {
              const selected = treatmentPreference === pref;
              const desc =
                pref === 'Organic / Natural First'
                  ? 'Prioritize botanical, cultural, and biological remedies.'
                  : pref === 'Integrated (Balanced)'
                    ? 'Combine prevention with low-toxicity options if warranted.'
                    : 'Include standard registered controls alongside safety intervals.';
              return (
                <label
                  key={pref}
                  className={`flex flex-col gap-1 rounded-xl border p-3.5 cursor-pointer transition-colors min-h-[44px] ${
                    selected
                      ? 'border-forest bg-forest-50 ring-1 ring-forest'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="treatmentPreference"
                      value={pref}
                      checked={selected}
                      onChange={() => setTreatmentPreference(pref)}
                      className="h-4 w-4 text-forest focus:ring-forest"
                    />
                    <span className="text-sm font-semibold text-charcoal">{pref}</span>
                  </div>
                  <p className="text-xs text-slate-600 pl-6 leading-snug">{desc}</p>
                </label>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="responseLanguage" className="field-label">Response Language</label>
            <select
              id="responseLanguage"
              value={responseLanguage}
              onChange={(e) => setResponseLanguage(e.target.value as (typeof RESPONSE_LANGUAGES)[number])}
              className="field-input"
            >
              {RESPONSE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="budgetTier" className="field-label">Budget Tier</label>
            <select
              id="budgetTier"
              value={budgetTier}
              onChange={(e) => setBudgetTier(e.target.value as (typeof BUDGET_TIERS)[number])}
              className="field-input"
            >
              {BUDGET_TIERS.map((tier) => (
                <option key={tier} value={tier}>{tier}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Submit Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        <p className="text-xs text-slate-500">
          Server runs at conservative temperature (0.2) with Zod validation and automatic fallback if offline.
        </p>
        <button type="submit" disabled={submitting} className="btn-primary !px-6 !py-3 text-base shrink-0">
          {submitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>Analyzing field &amp; weather…</span>
            </>
          ) : (
            <>
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              <span>Generate Advisory Plan</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
