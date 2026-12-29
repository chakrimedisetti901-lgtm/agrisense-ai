export const SOIL_TYPES = [
  'Alluvial',
  'Black (Regur)',
  'Red',
  'Laterite',
  'Loamy',
  'Sandy',
  'Clay',
  'Unknown',
] as const;

export const IRRIGATION_TYPES = [
  'Rain-fed',
  'Drip',
  'Sprinkler',
  'Flood / Canal',
  'Borewell',
] as const;

export const AREA_UNITS = ['acres', 'hectares', 'sq_meters'] as const;

export const PROFILE_UNITS = ['acres', 'hectares'] as const;

export const GROWTH_STAGES = [
  'Nursery / Seedling',
  'Vegetative',
  'Flowering',
  'Fruiting / Grain Filling',
  'Maturity / Pre-Harvest',
] as const;

export const SYMPTOM_CATEGORIES = [
  'Leaf Discoloration / Yellowing',
  'Spots / Lesions',
  'Wilting / Drooping',
  'Visible Insects / Pests',
  'Stunted Growth',
  'Root / Stem Rot',
  'Fruit Drop / Damage',
  'Soil / Nutrient Planning (No Symptoms)',
] as const;

export const TREATMENT_PREFERENCES = [
  'Organic / Natural First',
  'Integrated (Balanced)',
  'Conventional / Fast-Acting',
] as const;

export const RESPONSE_LANGUAGES = [
  'English',
  'Telugu',
  'Hindi',
  'Tamil',
  'Kannada',
  'Marathi',
] as const;

export const BUDGET_TIERS = [
  'Low-Cost / Smallholder',
  'Standard',
  'Commercial Precision',
] as const;

export const SEVERITY_LEVELS = ['Low', 'Moderate', 'High'] as const;

export const CONFIDENCE_LEVELS = ['Low', 'Medium', 'High'] as const;

export const TREATMENT_TYPES = ['Organic', 'Biological', 'Chemical'] as const;

export const COMMON_CROPS = [
  'Rice / Paddy',
  'Wheat',
  'Cotton',
  'Maize',
  'Tomato',
  'Chili',
  'Sugarcane',
  'Groundnut',
  'Banana',
  'Mango',
  'Soybean',
  'Onion',
  'Potato',
  'Pulses (Tur / Pigeon Pea)',
  'Chickpea (Gram)',
  'Brinjal / Eggplant',
  'Okra (Ladyfinger)',
  'Turmeric',
  'Coffee',
  'Mustard',
] as const;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const UI_LANGUAGE_CODES = ['en', 'te', 'hi', 'ta', 'kn', 'mr'] as const;

export const LANGUAGE_NAME_TO_CODE: Record<(typeof RESPONSE_LANGUAGES)[number], (typeof UI_LANGUAGE_CODES)[number]> = {
  English: 'en',
  Telugu: 'te',
  Hindi: 'hi',
  Tamil: 'ta',
  Kannada: 'kn',
  Marathi: 'mr',
};

export const LANGUAGE_CODE_TO_NAME: Record<(typeof UI_LANGUAGE_CODES)[number], (typeof RESPONSE_LANGUAGES)[number]> = {
  en: 'English',
  te: 'Telugu',
  hi: 'Hindi',
  ta: 'Tamil',
  kn: 'Kannada',
  mr: 'Marathi',
};

export const SEASONS = ['Kharif (Monsoon)', 'Rabi (Winter)', 'Zaid (Summer)', 'Perennial'] as const;

export type SoilType = (typeof SOIL_TYPES)[number];
export type IrrigationType = (typeof IRRIGATION_TYPES)[number];
export type AreaUnit = (typeof AREA_UNITS)[number];
export type ProfileUnit = (typeof PROFILE_UNITS)[number];
export type GrowthStage = (typeof GROWTH_STAGES)[number];
export type SymptomCategory = (typeof SYMPTOM_CATEGORIES)[number];
export type TreatmentPreference = (typeof TREATMENT_PREFERENCES)[number];
export type ResponseLanguage = (typeof RESPONSE_LANGUAGES)[number];
export type BudgetTier = (typeof BUDGET_TIERS)[number];
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];
export type TreatmentType = (typeof TREATMENT_TYPES)[number];
export type UiLanguageCode = (typeof UI_LANGUAGE_CODES)[number];
export type SeasonType = (typeof SEASONS)[number];
