import type {
  AdvisoryDetail,
  AdvisoryMessage,
  AdvisoryRecord,
  ApiErrorResponse,
  CreateFarmPlotInput,
  FarmPlot,
  GenerateAdvisoryInput,
  Profile,
  UpdateProfileInput,
  WeatherSnapshot,
} from '@shared/schemas';
import { getAccessToken, isSupabaseEnabled, supabase } from './supabase';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(message: string, code: string, status: number, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers,
  });

  if (!res.ok) {
    let payload: ApiErrorResponse | null = null;
    try {
      payload = (await res.json()) as ApiErrorResponse;
    } catch {
      payload = null;
    }
    throw new ApiClientError(
      payload?.error ?? `Request failed (${res.status})`,
      payload?.code ?? 'HTTP_ERROR',
      res.status,
      payload?.details
    );
  }
  return (await res.json()) as T;
}

export interface AuthMeResponse {
  profile: Profile;
  plots: FarmPlot[];
  backend?: 'supabase' | 'sqlite';
}

export interface GeocodeItem {
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  displayName: string;
}

export const api = {
  getHealth: () =>
    requestJson<{
      status: string;
      aiConfigured: boolean;
      aiProvider: string;
      supabaseConfigured: boolean;
      databaseMode: string;
      timestamp: string;
    }>('/api/health'),

  getMe: () => requestJson<AuthMeResponse>('/api/auth/me'),

  continueGuest: async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    return requestJson<AuthMeResponse>('/api/auth/guest', { method: 'POST' });
  },

  register: async (payload: {
    full_name: string;
    email: string;
    password: string;
    location_name: string;
    latitude: number;
    longitude: number;
    default_unit: 'acres' | 'hectares';
    preferred_language: Profile['preferred_language'];
    primary_soil_type: Profile['primary_soil_type'];
    farm_size: number;
  }): Promise<{ needsEmailConfirmation?: boolean }> => {
    if (isSupabaseEnabled && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: payload.email,
        password: payload.password,
        options: {
          data: {
            full_name: payload.full_name,
            location_name: payload.location_name,
            latitude: payload.latitude,
            longitude: payload.longitude,
            default_unit: payload.default_unit,
            preferred_language: payload.preferred_language,
            primary_soil_type: payload.primary_soil_type,
            farm_size: payload.farm_size,
          },
        },
      });
      if (error) {
        throw new ApiClientError(error.message, 'SUPABASE_AUTH_ERROR', 400);
      }
      if (!data.session) {
        return { needsEmailConfirmation: true };
      }
      // Provision profile & starter plot under RLS
      await requestJson<AuthMeResponse>('/api/auth/me');
      await requestJson<{ plots: FarmPlot[] }>('/api/plots', {
        method: 'POST',
        body: JSON.stringify({
          plot_name: 'Main Home Plot',
          area_value: payload.farm_size,
          area_unit: payload.default_unit,
          soil_type: payload.primary_soil_type,
          irrigation_type: 'Rain-fed',
          previous_crop: '',
        }),
      });
      return { needsEmailConfirmation: false };
    }

    await requestJson<AuthMeResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return { needsEmailConfirmation: false };
  },

  login: async (payload: { email: string; password: string }) => {
    if (isSupabaseEnabled && supabase) {
      const { error } = await supabase.auth.signInWithPassword({
        email: payload.email,
        password: payload.password,
      });
      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes('email not confirmed')) {
          throw new ApiClientError(
            'Your email is not confirmed yet. Please click the confirmation link sent to your inbox (or spam folder), then sign in.',
            'EMAIL_NOT_CONFIRMED',
            403
          );
        }
        if (lower.includes('invalid login credentials')) {
          throw new ApiClientError(
            'Invalid email or password. If you have not created an account yet, switch to Create Account first.',
            'INVALID_CREDENTIALS',
            401
          );
        }
        throw new ApiClientError(error.message, 'INVALID_CREDENTIALS', 401);
      }
      return requestJson<AuthMeResponse>('/api/auth/me');
    }

    return requestJson<AuthMeResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resendConfirmation: async (email: string) => {
    if (!isSupabaseEnabled || !supabase) {
      throw new ApiClientError('Email confirmation is only used with Supabase Auth.', 'NOT_CONFIGURED', 400);
    }
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    if (error) {
      throw new ApiClientError(error.message, 'RESEND_FAILED', 400);
    }
    return { sent: true };
  },

  logout: async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    return requestJson<{ status: string }>('/api/auth/logout', { method: 'POST' });
  },

  updateProfile: (payload: UpdateProfileInput) =>
    requestJson<{ profile: Profile }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getPlots: () => requestJson<{ plots: FarmPlot[] }>('/api/plots'),

  createPlot: (payload: CreateFarmPlotInput) =>
    requestJson<{ plots: FarmPlot[]; createdId: string }>('/api/plots', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deletePlot: (id: string) =>
    requestJson<{ deleted: boolean; id: string }>(`/api/plots/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getWeather: (lat: number, lon: number, name?: string) => {
    const params = new URLSearchParams({ lat: String(lat), lon: String(lon) });
    if (name) params.set('name', name);
    return requestJson<WeatherSnapshot>(`/api/weather?${params.toString()}`);
  },

  geocode: (query: string) =>
    requestJson<{ results: GeocodeItem[] }>(`/api/geocode?q=${encodeURIComponent(query)}`),

  listAdvisories: (filters?: { crop?: string; severity?: string; search?: string }) => {
    const params = new URLSearchParams();
    if (filters?.crop) params.set('crop', filters.crop);
    if (filters?.severity) params.set('severity', filters.severity);
    if (filters?.search) params.set('search', filters.search);
    const qs = params.toString();
    return requestJson<{ advisories: AdvisoryRecord[]; count: number }>(
      `/api/advisories${qs ? `?${qs}` : ''}`
    );
  },

  getAdvisory: (id: string) =>
    requestJson<AdvisoryDetail>(`/api/advisories/${encodeURIComponent(id)}`),

  generateAdvisory: (payload: GenerateAdvisoryInput) =>
    requestJson<AdvisoryDetail>('/api/advisories/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendFollowUp: (advisoryId: string, message: string) =>
    requestJson<{
      source: 'gemini' | 'openai' | 'fallback';
      userMessage: AdvisoryMessage;
      assistantMessage: AdvisoryMessage;
    }>(`/api/advisories/${encodeURIComponent(advisoryId)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  deleteAdvisory: (id: string) =>
    requestJson<{ deleted: boolean; id: string }>(`/api/advisories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
