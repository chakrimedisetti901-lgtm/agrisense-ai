import crypto from 'node:crypto';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { Request } from 'express';
import { MAX_IMAGE_BYTES } from '../shared/constants.js';
import type {
  AdvisoryDetail,
  AdvisoryMessage,
  AdvisoryRecord,
  CreateFarmPlotInput,
  FarmPlot,
  Profile,
  UpdateProfileInput,
} from '../shared/schemas.js';
import { config } from './config.js';
import { UploadValidationError } from './storage.js';

export interface SupabaseAuthContext {
  client: SupabaseClient;
  user: User;
  token: string;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export async function getSupabaseAuthContext(req: Request): Promise<SupabaseAuthContext | null> {
  if (!config.isSupabaseConfigured) return null;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const client = createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;

  return { client, user: data.user, token };
}

export async function ensureSupabaseProfile(ctx: SupabaseAuthContext): Promise<Profile> {
  const { data: existing } = await ctx.client
    .from('profiles')
    .select('*')
    .eq('id', ctx.user.id)
    .maybeSingle();

  if (existing) {
    return existing as Profile;
  }

  const fallbackName =
    (typeof ctx.user.user_metadata?.full_name === 'string' && ctx.user.user_metadata.full_name.trim()) ||
    ctx.user.email?.split('@')[0] ||
    'Grower';

  const newProfile = {
    id: ctx.user.id,
    full_name: fallbackName.slice(0, 120),
    location_name:
      typeof ctx.user.user_metadata?.location_name === 'string'
        ? ctx.user.user_metadata.location_name
        : 'Warangal, Telangana',
    latitude:
      typeof ctx.user.user_metadata?.latitude === 'number'
        ? ctx.user.user_metadata.latitude
        : 17.9689,
    longitude:
      typeof ctx.user.user_metadata?.longitude === 'number'
        ? ctx.user.user_metadata.longitude
        : 79.5941,
    default_unit:
      ctx.user.user_metadata?.default_unit === 'hectares' ? 'hectares' : 'acres',
    preferred_language:
      typeof ctx.user.user_metadata?.preferred_language === 'string'
        ? ctx.user.user_metadata.preferred_language
        : 'en',
    primary_soil_type:
      typeof ctx.user.user_metadata?.primary_soil_type === 'string'
        ? ctx.user.user_metadata.primary_soil_type
        : 'Loamy',
    farm_size:
      typeof ctx.user.user_metadata?.farm_size === 'number' && ctx.user.user_metadata.farm_size > 0
        ? ctx.user.user_metadata.farm_size
        : 2,
    is_guest: false,
  };

  const { data: inserted, error } = await ctx.client
    .from('profiles')
    .insert(newProfile)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Could not provision Supabase profile: ${error.message}`);
  }
  return inserted as Profile;
}

export async function updateSupabaseProfile(
  ctx: SupabaseAuthContext,
  patch: UpdateProfileInput
): Promise<Profile> {
  const { data, error } = await ctx.client
    .from('profiles')
    .update(patch)
    .eq('id', ctx.user.id)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Failed to update profile: ${error.message}`);
  }
  return data as Profile;
}

export async function listSupabasePlots(ctx: SupabaseAuthContext): Promise<FarmPlot[]> {
  const { data, error } = await ctx.client
    .from('farm_plots')
    .select('*')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to load farm plots: ${error.message}`);
  }
  return (data ?? []) as FarmPlot[];
}

export async function createSupabasePlot(
  ctx: SupabaseAuthContext,
  input: CreateFarmPlotInput
): Promise<{ plots: FarmPlot[]; createdId: string }> {
  const { data: created, error } = await ctx.client
    .from('farm_plots')
    .insert({
      user_id: ctx.user.id,
      plot_name: input.plot_name,
      area_value: input.area_value,
      area_unit: input.area_unit,
      soil_type: input.soil_type,
      irrigation_type: input.irrigation_type,
      previous_crop: input.previous_crop,
    })
    .select('id')
    .single();

  if (error) {
    throw new Error(`Failed to create farm plot: ${error.message}`);
  }
  const plots = await listSupabasePlots(ctx);
  return { plots, createdId: String(created.id) };
}

export async function deleteSupabasePlot(
  ctx: SupabaseAuthContext,
  plotId: string
): Promise<boolean> {
  const { data, error } = await ctx.client
    .from('farm_plots')
    .delete()
    .eq('id', plotId)
    .eq('user_id', ctx.user.id)
    .select('id');

  if (error) {
    throw new Error(`Failed to delete farm plot: ${error.message}`);
  }
  return (data ?? []).length > 0;
}

export async function uploadLeafImageToSupabase(
  ctx: SupabaseAuthContext,
  dataUrl: string,
  declaredMime: string
): Promise<string> {
  const ext = MIME_TO_EXT[declaredMime];
  if (!ext) {
    throw new UploadValidationError(
      'Unsupported image type. Allowed formats: JPEG, PNG, WebP.',
      'UNSUPPORTED_MIME_TYPE',
      400
    );
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match || match[1] !== declaredMime) {
    throw new UploadValidationError('Invalid image data URL encoding.', 'INVALID_IMAGE_ENCODING', 400);
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) {
    throw new UploadValidationError('Image file is empty.', 'EMPTY_IMAGE', 400);
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new UploadValidationError('Image exceeds maximum allowed size of 5 MB.', 'IMAGE_TOO_LARGE', 413);
  }
  if (!matchesMagicBytes(buffer, declaredMime)) {
    throw new UploadValidationError(
      'File contents do not match a valid JPEG, PNG, or WebP image.',
      'INVALID_IMAGE_SIGNATURE',
      400
    );
  }

  const objectPath = `${ctx.user.id}/${crypto.randomUUID()}${ext}`;
  const { error } = await ctx.client.storage
    .from('leaf-images')
    .upload(objectPath, buffer, {
      contentType: declaredMime,
      upsert: false,
    });

  if (error) {
    throw new Error(`Failed to upload leaf image to Supabase Storage: ${error.message}`);
  }
  return objectPath;
}

async function resolveSignedImageUrl(
  ctx: SupabaseAuthContext,
  imageRef: string | null
): Promise<string | null> {
  if (!imageRef) return null;
  if (imageRef.startsWith('http://') || imageRef.startsWith('https://') || imageRef.startsWith('/uploads/')) {
    return imageRef;
  }
  const { data } = await ctx.client.storage.from('leaf-images').createSignedUrl(imageRef, 3600);
  return data?.signedUrl ?? null;
}

export async function listSupabaseAdvisories(
  ctx: SupabaseAuthContext,
  filters: { crop?: string; severity?: string; search?: string }
): Promise<AdvisoryRecord[]> {
  let query = ctx.client
    .from('advisories')
    .select('*')
    .eq('user_id', ctx.user.id)
    .order('created_at', { ascending: false });

  if (filters.crop) {
    query = query.ilike('crop_name', `%${filters.crop}%`);
  }
  if (filters.severity) {
    query = query.eq('severity_level', filters.severity);
  }
  const { data, error } = await query;
  if (error) {
    throw new Error(`Failed to load advisories: ${error.message}`);
  }

  let items = (data ?? []) as AdvisoryRecord[];
  if (filters.search) {
    const q = filters.search.toLowerCase();
    items = items.filter((a) =>
      `${a.crop_name} ${a.symptoms_text} ${JSON.stringify(a.ai_response_json)}`.toLowerCase().includes(q)
    );
  }

  return Promise.all(
    items.map(async (item) => ({
      ...item,
      image_url: await resolveSignedImageUrl(ctx, item.image_url),
    }))
  );
}

export async function getSupabaseAdvisoryDetail(
  ctx: SupabaseAuthContext,
  advisoryId: string
): Promise<AdvisoryDetail | null> {
  const { data: row, error } = await ctx.client
    .from('advisories')
    .select('*')
    .eq('id', advisoryId)
    .eq('user_id', ctx.user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch advisory: ${error.message}`);
  }
  if (!row) return null;

  const { data: msgs, error: msgError } = await ctx.client
    .from('advisory_messages')
    .select('*')
    .eq('advisory_id', advisoryId)
    .order('created_at', { ascending: true });

  if (msgError) {
    throw new Error(`Failed to fetch advisory messages: ${msgError.message}`);
  }

  const record = row as AdvisoryRecord;
  return {
    ...record,
    image_url: await resolveSignedImageUrl(ctx, record.image_url),
    messages: (msgs ?? []) as AdvisoryMessage[],
  };
}

export async function deleteSupabaseAdvisory(
  ctx: SupabaseAuthContext,
  advisoryId: string
): Promise<boolean> {
  const { data: existing } = await ctx.client
    .from('advisories')
    .select('id, image_url')
    .eq('id', advisoryId)
    .eq('user_id', ctx.user.id)
    .maybeSingle();

  if (!existing) return false;

  const { error } = await ctx.client
    .from('advisories')
    .delete()
    .eq('id', advisoryId)
    .eq('user_id', ctx.user.id);

  if (error) {
    throw new Error(`Failed to delete advisory: ${error.message}`);
  }

  if (typeof existing.image_url === 'string' && !existing.image_url.startsWith('/uploads/')) {
    await ctx.client.storage.from('leaf-images').remove([existing.image_url]);
  }
  return true;
}
