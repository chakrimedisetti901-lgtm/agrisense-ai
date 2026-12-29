import { z } from 'zod';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  AREA_UNITS,
  BUDGET_TIERS,
  CONFIDENCE_LEVELS,
  GROWTH_STAGES,
  IRRIGATION_TYPES,
  MAX_IMAGE_BYTES,
  PROFILE_UNITS,
  RESPONSE_LANGUAGES,
  SEASONS,
  SEVERITY_LEVELS,
  SOIL_TYPES,
  SYMPTOM_CATEGORIES,
  TREATMENT_PREFERENCES,
  TREATMENT_TYPES,
  UI_LANGUAGE_CODES,
} from './constants.js';

export const ApiErrorSchema = z.object({
  error: z.string(),
  code: z.string(),
  details: z.unknown().optional(),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorSchema>;

export const ProfileSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().min(1).max(120),
  location_name: z.string().max(180),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  default_unit: z.enum(PROFILE_UNITS),
  preferred_language: z.enum(UI_LANGUAGE_CODES),
  primary_soil_type: z.enum(SOIL_TYPES).optional().default('Loamy'),
  farm_size: z.number().positive().max(100000).optional().default(2),
  is_guest: z.boolean().optional().default(false),
  created_at: z.string(),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const UpdateProfileSchema = z.object({
  full_name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
  location_name: z.string().trim().min(2, 'Location must be at least 2 characters').max(180).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  default_unit: z.enum(PROFILE_UNITS).optional(),
  preferred_language: z.enum(UI_LANGUAGE_CODES).optional(),
  primary_soil_type: z.enum(SOIL_TYPES).optional(),
  farm_size: z.number().positive().max(100000).optional(),
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

export const AuthRegisterSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Please enter a valid email address').max(180),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  location_name: z.string().trim().min(2, 'Location is required').max(180).default('Hyderabad, Telangana'),
  latitude: z.number().min(-90).max(90).default(17.385),
  longitude: z.number().min(-180).max(180).default(78.4867),
  default_unit: z.enum(PROFILE_UNITS).default('acres'),
  preferred_language: z.enum(UI_LANGUAGE_CODES).default('en'),
  primary_soil_type: z.enum(SOIL_TYPES).default('Loamy'),
  farm_size: z.number().positive().max(100000).default(2),
});

export const AuthLoginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const FarmPlotSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  plot_name: z.string().min(1).max(100),
  area_value: z.number().positive(),
  area_unit: z.enum(AREA_UNITS),
  soil_type: z.enum(SOIL_TYPES),
  irrigation_type: z.enum(IRRIGATION_TYPES),
  previous_crop: z.string().max(80).optional().default(''),
  created_at: z.string(),
});
export type FarmPlot = z.infer<typeof FarmPlotSchema>;

export const CreateFarmPlotSchema = z.object({
  plot_name: z.string().trim().min(2, 'Plot name must be at least 2 characters').max(100),
  area_value: z.number().positive('Area must be greater than 0').max(100000),
  area_unit: z.enum(AREA_UNITS).default('acres'),
  soil_type: z.enum(SOIL_TYPES),
  irrigation_type: z.enum(IRRIGATION_TYPES),
  previous_crop: z.string().trim().max(80).optional().default(''),
});
export type CreateFarmPlotInput = z.infer<typeof CreateFarmPlotSchema>;

export const LikelyCauseSchema = z.object({
  name: z.string().min(1),
  confidence: z.enum(CONFIDENCE_LEVELS),
  reasoning: z.string().min(1),
});
export type LikelyCause = z.infer<typeof LikelyCauseSchema>;

export const TreatmentOptionSchema = z.object({
  type: z.enum(TREATMENT_TYPES),
  product_or_practice: z.string().min(1),
  dosage_guidance: z.string().min(1),
  timing_notes: z.string().min(1),
  safety_interval: z.string().min(1),
});
export type TreatmentOption = z.infer<typeof TreatmentOptionSchema>;

export const AiAdvisoryResponseSchema = z.object({
  summary: z.string().min(10),
  likely_causes: z.array(LikelyCauseSchema).min(1).max(6),
  severity_level: z.enum(SEVERITY_LEVELS),
  immediate_actions: z.array(z.string().min(1)).min(1).max(10),
  treatment_options: z.array(TreatmentOptionSchema).min(1).max(8),
  preventive_checklist: z.array(z.string().min(1)).min(1).max(10),
  when_to_escalate: z.string().min(10),
  nutrient_focus: z
    .array(
      z.object({
        nutrient: z.string(),
        recommended: z.number().min(0).max(100),
        typicalBaseline: z.number().min(0).max(100),
        unit: z.string(),
      })
    )
    .optional(),
  safety_disclaimer: z.string().optional(),
  source: z.enum(['gemini', 'openai', 'fallback']).optional(),
  fallback_reason: z.string().optional(),
});
export type AiAdvisoryResponse = z.infer<typeof AiAdvisoryResponseSchema>;

export const DailyForecastSchema = z.object({
  date: z.string(),
  tempMaxC: z.number(),
  tempMinC: z.number(),
  rainProbPct: z.number().min(0).max(100),
  precipitationMm: z.number().min(0),
  humidityPct: z.number().min(0).max(100),
  windSpeedKmh: z.number().min(0),
  weatherCode: z.number(),
  condition: z.string(),
});
export type DailyForecast = z.infer<typeof DailyForecastSchema>;

export const SprayWindowRatingSchema = z.enum(['Optimal', 'Caution', 'Avoid']);
export type SprayWindowRating = z.infer<typeof SprayWindowRatingSchema>;

export const SprayWindowSlotSchema = z.object({
  date: z.string(),
  label: z.string(),
  rating: SprayWindowRatingSchema,
  score: z.number().min(0).max(100),
  recommendedHours: z.string(),
  reasons: z.array(z.string()),
});
export type SprayWindowSlot = z.infer<typeof SprayWindowSlotSchema>;

export const WeatherSnapshotSchema = z.object({
  location: z.object({
    latitude: z.number(),
    longitude: z.number(),
    name: z.string().optional(),
  }),
  fetchedAt: z.string(),
  source: z.enum(['open-meteo', 'fallback']),
  fallbackReason: z.string().optional(),
  current: z.object({
    temperatureC: z.number(),
    humidityPct: z.number(),
    windSpeedKmh: z.number(),
    rainProbPct: z.number(),
    weatherCode: z.number(),
    condition: z.string(),
  }),
  daily: z.array(DailyForecastSchema).min(1).max(7),
  sprayWindow: z.object({
    currentRating: SprayWindowRatingSchema,
    bestDay: SprayWindowSlotSchema,
    summary: z.string(),
    slots: z.array(SprayWindowSlotSchema),
  }),
});
export type WeatherSnapshot = z.infer<typeof WeatherSnapshotSchema>;

export const LeafImagePayloadSchema = z.object({
  dataUrl: z
    .string()
    .refine((val) => val.startsWith('data:image/'), 'Image must be a valid base64 image data URL'),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_IMAGE_BYTES, 'Image exceeds the 5 MB limit'),
  fileName: z.string().max(180).optional(),
});
export type LeafImagePayload = z.infer<typeof LeafImagePayloadSchema>;

export const GenerateAdvisorySchema = z.object({
  plotId: z.string().uuid().nullable().optional(),
  // A. Location & Plot Parameters
  locationName: z.string().trim().min(2, 'Location must be at least 2 characters').max(180),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  plotArea: z.number().positive('Plot area must be greater than 0').max(100000).default(1),
  areaUnit: z.enum(AREA_UNITS).default('acres'),
  soilType: z.enum(SOIL_TYPES),
  irrigationType: z.enum(IRRIGATION_TYPES),
  // B. Crop & Condition Details
  cropName: z.string().trim().min(2, 'Crop name is required').max(100),
  growthStage: z.enum(GROWTH_STAGES),
  plantingDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Planting date must use YYYY-MM-DD format')
    .optional()
    .or(z.literal('')),
  previousCrop: z.string().trim().max(80).optional().default(''),
  season: z.enum(SEASONS).optional(),
  symptomCategory: z.array(z.enum(SYMPTOM_CATEGORIES)).default([]),
  symptomsDescription: z
    .string()
    .trim()
    .min(10, 'Please describe observations in at least 10 characters')
    .max(1500, 'Description cannot exceed 1500 characters'),
  leafImage: LeafImagePayloadSchema.nullable().optional(),
  // C. Advisory Preferences
  treatmentPreference: z.enum(TREATMENT_PREFERENCES).default('Integrated (Balanced)'),
  responseLanguage: z.enum(RESPONSE_LANGUAGES).default('English'),
  budgetTier: z.enum(BUDGET_TIERS).default('Low-Cost / Smallholder'),
});
export type GenerateAdvisoryInput = z.infer<typeof GenerateAdvisorySchema>;

export const AdvisoryMessageSchema = z.object({
  id: z.string().uuid(),
  advisory_id: z.string().uuid(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  created_at: z.string(),
});
export type AdvisoryMessage = z.infer<typeof AdvisoryMessageSchema>;

export const AdvisoryRecordSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  plot_id: z.string().uuid().nullable(),
  crop_name: z.string(),
  growth_stage: z.string(),
  symptoms_text: z.string(),
  image_url: z.string().nullable(),
  severity_level: z.enum(SEVERITY_LEVELS),
  ai_response_json: AiAdvisoryResponseSchema,
  weather_snapshot_json: WeatherSnapshotSchema,
  input_meta_json: z.record(z.unknown()).optional(),
  created_at: z.string(),
});
export type AdvisoryRecord = z.infer<typeof AdvisoryRecordSchema>;

export const AdvisoryDetailSchema = AdvisoryRecordSchema.extend({
  messages: z.array(AdvisoryMessageSchema),
});
export type AdvisoryDetail = z.infer<typeof AdvisoryDetailSchema>;

export const FollowUpChatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(2, 'Please enter a question')
    .max(1000, 'Question cannot exceed 1000 characters'),
});
export type FollowUpChatInput = z.infer<typeof FollowUpChatSchema>;

export const WeatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90, 'Latitude must be >= -90').max(90, 'Latitude must be <= 90'),
  lon: z.coerce.number().min(-180, 'Longitude must be >= -180').max(180, 'Longitude must be <= 180'),
  name: z.string().trim().max(180).optional(),
});

export const AdvisoryListQuerySchema = z.object({
  crop: z.string().trim().max(100).optional(),
  severity: z.enum(SEVERITY_LEVELS).optional(),
  search: z.string().trim().max(120).optional(),
});
