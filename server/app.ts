import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import {
  AdvisoryListQuerySchema,
  AuthLoginSchema,
  AuthRegisterSchema,
  CreateFarmPlotSchema,
  FollowUpChatSchema,
  GenerateAdvisorySchema,
  UpdateProfileSchema,
  WeatherQuerySchema,
} from '../shared/schemas.js';
import { config } from './config.js';
import {
  GUEST_PROFILE_ID,
  getAdvisoryDetail,
  getDb,
  getPlotsByUser,
  getProfileById,
  listAdvisories,
} from './db.js';
import {
  clearSessionCookie,
  hashPassword,
  resolveUserId,
  setSessionCookie,
  verifyPassword,
} from './auth.js';
import {
  UploadValidationError,
  deleteStoredImage,
  ensureUploadDir,
  saveValidatedLeafImage,
} from './storage.js';
import { fetchWeatherSnapshot, geocodeLocation } from './weatherService.js';
import { generateCropAdvisory, generateFollowUpAnswer } from './aiService.js';
import {
  createSupabasePlot,
  deleteSupabaseAdvisory,
  deleteSupabasePlot,
  ensureSupabaseProfile,
  getSupabaseAdvisoryDetail,
  getSupabaseAuthContext,
  listSupabaseAdvisories,
  listSupabasePlots,
  updateSupabaseProfile,
  uploadLeafImageToSupabase,
} from './supabase.js';

function sendError(res: Response, status: number, error: string, code: string, details?: unknown): void {
  res.status(status).json({ error, code, ...(details !== undefined ? { details } : {}) });
}

export interface CreateAppOptions {
  db?: DatabaseSync;
  uploadDir?: string;
  skipRateLimit?: boolean;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createApp(options: CreateAppOptions = {}): express.Express {
  const db = options.db ?? getDb();
  const uploadDir = options.uploadDir ?? config.uploadDir;
  ensureUploadDir(uploadDir);

  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-origin' },
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        const allowed = config.corsOrigin.split(',').map((s) => s.trim());
        if (
          allowed.includes(origin) ||
          origin.endsWith('.vercel.app') ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:')
        ) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '8mb' }));

  const aiRateLimiter = options.skipRateLimit
    ? (_req: Request, _res: Response, next: NextFunction) => next()
    : rateLimit({
        windowMs: 60 * 1000,
        limit: 20,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        handler: (_req, res) => {
          sendError(
            res,
            429,
            'Too many AI advisory requests. Please wait a minute before trying again.',
            'RATE_LIMIT_EXCEEDED'
          );
        },
      });

  app.use(
    '/uploads',
    express.static(uploadDir, {
      fallthrough: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      aiConfigured: Boolean(config.geminiApiKey || config.openaiApiKey),
      aiProvider: config.geminiApiKey ? 'gemini' : config.openaiApiKey ? 'openai' : 'fallback',
      supabaseConfigured: config.isSupabaseConfigured,
      databaseMode: config.isSupabaseConfigured ? 'supabase-postgres + sqlite-guest-demo' : 'sqlite-local',
      timestamp: new Date().toISOString(),
    });
  });

  // Auth & Profile endpoints
  app.get('/api/auth/me', async (req, res, next) => {
    try {
      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        const profile = await ensureSupabaseProfile(sbCtx);
        const plots = await listSupabasePlots(sbCtx);
        res.json({ profile, plots, backend: 'supabase' });
        return;
      }

      const userId = resolveUserId(req);
      const profile = getProfileById(db, userId) ?? getProfileById(db, GUEST_PROFILE_ID);
      if (!profile) {
        sendError(res, 404, 'Profile not found', 'PROFILE_NOT_FOUND');
        return;
      }
      const plots = getPlotsByUser(db, profile.id);
      res.json({ profile, plots, backend: 'sqlite' });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/guest', (_req, res) => {
    setSessionCookie(res, GUEST_PROFILE_ID);
    const profile = getProfileById(db, GUEST_PROFILE_ID);
    const plots = getPlotsByUser(db, GUEST_PROFILE_ID);
    res.json({ profile, plots, backend: 'sqlite' });
  });

  app.post('/api/auth/register', (req, res) => {
    const parsed = AuthRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'Invalid registration details', 'VALIDATION_ERROR', parsed.error.flatten());
      return;
    }
    const data = parsed.data;
    const emailLower = data.email.toLowerCase();
    const exists = db.prepare('SELECT user_id FROM auth_credentials WHERE email = ?').get(emailLower);
    if (exists) {
      sendError(res, 409, 'An account with this email already exists', 'EMAIL_EXISTS');
      return;
    }
    const userId = crypto.randomUUID();
    const passwordHash = hashPassword(data.password);

    db.prepare(`
      INSERT INTO profiles (id, full_name, location_name, latitude, longitude, default_unit, preferred_language, primary_soil_type, farm_size, is_guest)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      userId,
      data.full_name,
      data.location_name,
      data.latitude,
      data.longitude,
      data.default_unit,
      data.preferred_language,
      data.primary_soil_type,
      data.farm_size
    );

    db.prepare(`
      INSERT INTO auth_credentials (user_id, email, password_hash)
      VALUES (?, ?, ?)
    `).run(userId, emailLower, passwordHash);

    db.prepare(`
      INSERT INTO farm_plots (id, user_id, plot_name, area_value, area_unit, soil_type, irrigation_type, previous_crop)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      userId,
      'Main Home Plot',
      data.farm_size,
      data.default_unit,
      data.primary_soil_type,
      'Rain-fed',
      ''
    );

    setSessionCookie(res, userId);
    res.status(201).json({
      profile: getProfileById(db, userId),
      plots: getPlotsByUser(db, userId),
      backend: 'sqlite',
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const parsed = AuthLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'Please provide valid email and password', 'VALIDATION_ERROR', parsed.error.flatten());
      return;
    }
    const row = db
      .prepare('SELECT user_id, password_hash FROM auth_credentials WHERE email = ?')
      .get(parsed.data.email.toLowerCase()) as { user_id: string; password_hash: string } | undefined;

    if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
      sendError(res, 401, 'Invalid email or password', 'INVALID_CREDENTIALS');
      return;
    }
    setSessionCookie(res, row.user_id);
    res.json({
      profile: getProfileById(db, row.user_id),
      plots: getPlotsByUser(db, row.user_id),
      backend: 'sqlite',
    });
  });

  app.post('/api/auth/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ status: 'signed_out' });
  });

  app.patch('/api/profile', async (req, res, next) => {
    try {
      const parsed = UpdateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        sendError(res, 400, 'Invalid profile update payload', 'VALIDATION_ERROR', parsed.error.flatten());
        return;
      }
      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        await ensureSupabaseProfile(sbCtx);
        const profile = await updateSupabaseProfile(sbCtx, parsed.data);
        res.json({ profile });
        return;
      }

      const userId = resolveUserId(req);
      const current = getProfileById(db, userId);
      if (!current) {
        sendError(res, 404, 'Profile not found', 'PROFILE_NOT_FOUND');
        return;
      }
      const u = parsed.data;
      db.prepare(`
        UPDATE profiles
        SET full_name = ?, location_name = ?, latitude = ?, longitude = ?, default_unit = ?, preferred_language = ?, primary_soil_type = ?, farm_size = ?
        WHERE id = ?
      `).run(
        u.full_name ?? current.full_name,
        u.location_name ?? current.location_name,
        u.latitude ?? current.latitude,
        u.longitude ?? current.longitude,
        u.default_unit ?? current.default_unit,
        u.preferred_language ?? current.preferred_language,
        u.primary_soil_type ?? current.primary_soil_type ?? 'Loamy',
        u.farm_size ?? current.farm_size ?? 2,
        userId
      );
      res.json({ profile: getProfileById(db, userId) });
    } catch (err) {
      next(err);
    }
  });

  // Farm plots CRUD
  app.get('/api/plots', async (req, res, next) => {
    try {
      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        res.json({ plots: await listSupabasePlots(sbCtx) });
        return;
      }
      const userId = resolveUserId(req);
      res.json({ plots: getPlotsByUser(db, userId) });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/plots', async (req, res, next) => {
    try {
      const parsed = CreateFarmPlotSchema.safeParse(req.body);
      if (!parsed.success) {
        sendError(res, 400, 'Invalid plot details', 'VALIDATION_ERROR', parsed.error.flatten());
        return;
      }
      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        await ensureSupabaseProfile(sbCtx);
        const result = await createSupabasePlot(sbCtx, parsed.data);
        res.status(201).json(result);
        return;
      }
      const userId = resolveUserId(req);
      const id = crypto.randomUUID();
      const p = parsed.data;
      db.prepare(`
        INSERT INTO farm_plots (id, user_id, plot_name, area_value, area_unit, soil_type, irrigation_type, previous_crop)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, userId, p.plot_name, p.area_value, p.area_unit, p.soil_type, p.irrigation_type, p.previous_crop);

      res.status(201).json({ plots: getPlotsByUser(db, userId), createdId: id });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/plots/:id', async (req, res, next) => {
    try {
      const plotId = String(req.params.id);
      if (!UUID_REGEX.test(plotId)) {
        sendError(res, 400, 'Invalid plot ID format', 'INVALID_ID');
        return;
      }
      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        const deleted = await deleteSupabasePlot(sbCtx, plotId);
        if (!deleted) {
          sendError(res, 404, 'Farm plot not found', 'PLOT_NOT_FOUND');
          return;
        }
        res.json({ deleted: true, id: plotId });
        return;
      }

      const userId = resolveUserId(req);
      const result = db.prepare('DELETE FROM farm_plots WHERE id = ? AND user_id = ?').run(plotId, userId);
      if (result.changes === 0) {
        sendError(res, 404, 'Farm plot not found', 'PLOT_NOT_FOUND');
        return;
      }
      res.json({ deleted: true, id: plotId });
    } catch (err) {
      next(err);
    }
  });

  // Weather & Geocoding endpoints
  app.get('/api/weather', async (req, res, next) => {
    try {
      const parsed = WeatherQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        sendError(
          res,
          400,
          'Valid latitude (lat) and longitude (lon) query parameters are required',
          'VALIDATION_ERROR',
          parsed.error.flatten()
        );
        return;
      }
      const snapshot = await fetchWeatherSnapshot(parsed.data.lat, parsed.data.lon, parsed.data.name);
      res.json(snapshot);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/geocode', async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      if (q.trim().length < 2) {
        res.json({ results: [] });
        return;
      }
      const results = await geocodeLocation(q);
      res.json({ results });
    } catch (err) {
      next(err);
    }
  });

  // Advisories endpoints
  app.post('/api/advisories/generate', aiRateLimiter, async (req, res, next) => {
    let savedLocalImageUrl: string | null = null;
    try {
      const parsed = GenerateAdvisorySchema.safeParse(req.body);
      if (!parsed.success) {
        sendError(
          res,
          400,
          'Please check the highlighted advisory form fields.',
          'VALIDATION_ERROR',
          parsed.error.flatten()
        );
        return;
      }
      const input = parsed.data;
      const sbCtx = await getSupabaseAuthContext(req);
      const weather = await fetchWeatherSnapshot(
        input.latitude,
        input.longitude,
        input.locationName
      );
      const aiResponse = await generateCropAdvisory(input, weather);
      const inputMeta = {
        locationName: input.locationName,
        latitude: input.latitude,
        longitude: input.longitude,
        plotArea: input.plotArea,
        areaUnit: input.areaUnit,
        soilType: input.soilType,
        irrigationType: input.irrigationType,
        plantingDate: input.plantingDate || '',
        previousCrop: input.previousCrop || '',
        season: input.season || '',
        symptomCategory: input.symptomCategory,
        treatmentPreference: input.treatmentPreference,
        responseLanguage: input.responseLanguage,
        budgetTier: input.budgetTier,
      };

      if (sbCtx) {
        await ensureSupabaseProfile(sbCtx);
        if (input.plotId) {
          const { data: plotRow } = await sbCtx.client
            .from('farm_plots')
            .select('id')
            .eq('id', input.plotId)
            .eq('user_id', sbCtx.user.id)
            .maybeSingle();
          if (!plotRow) {
            sendError(res, 404, 'Selected farm plot was not found.', 'PLOT_NOT_FOUND');
            return;
          }
        }
        let imagePath: string | null = null;
        if (input.leafImage) {
          imagePath = await uploadLeafImageToSupabase(
            sbCtx,
            input.leafImage.dataUrl,
            input.leafImage.mimeType
          );
        }
        const { data: inserted, error } = await sbCtx.client
          .from('advisories')
          .insert({
            user_id: sbCtx.user.id,
            plot_id: input.plotId ?? null,
            crop_name: input.cropName,
            growth_stage: input.growthStage,
            symptoms_text: input.symptomsDescription,
            image_url: imagePath,
            severity_level: aiResponse.severity_level,
            ai_response_json: aiResponse,
            weather_snapshot_json: weather,
            input_meta_json: inputMeta,
          })
          .select('id')
          .single();

        if (error) {
          if (imagePath) {
            await sbCtx.client.storage.from('leaf-images').remove([imagePath]);
          }
          throw new Error(`Failed to save advisory to Supabase: ${error.message}`);
        }
        const detail = await getSupabaseAdvisoryDetail(sbCtx, String(inserted.id));
        res.status(201).json(detail);
        return;
      }

      // Guest Demo / Local SQLite path
      const userId = resolveUserId(req);
      if (input.plotId) {
        const ownsPlot = db
          .prepare('SELECT id FROM farm_plots WHERE id = ? AND user_id = ?')
          .get(input.plotId, userId);
        if (!ownsPlot) {
          sendError(res, 404, 'Selected farm plot was not found.', 'PLOT_NOT_FOUND');
          return;
        }
      }

      if (input.leafImage) {
        const saved = saveValidatedLeafImage(
          input.leafImage.dataUrl,
          input.leafImage.mimeType,
          uploadDir
        );
        savedLocalImageUrl = saved.imageUrl;
      }

      const id = crypto.randomUUID();
      const createdAt = new Date().toISOString();

      db.prepare(`
        INSERT INTO advisories (
          id, user_id, plot_id, crop_name, growth_stage, symptoms_text,
          image_url, severity_level, ai_response_json, weather_snapshot_json,
          input_meta_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        userId,
        input.plotId ?? null,
        input.cropName,
        input.growthStage,
        input.symptomsDescription,
        savedLocalImageUrl,
        aiResponse.severity_level,
        JSON.stringify(aiResponse),
        JSON.stringify(weather),
        JSON.stringify(inputMeta),
        createdAt
      );

      const detail = getAdvisoryDetail(db, userId, id);
      res.status(201).json(detail);
    } catch (err) {
      if (savedLocalImageUrl) {
        deleteStoredImage(savedLocalImageUrl, uploadDir);
      }
      if (err instanceof UploadValidationError) {
        sendError(res, err.statusCode, err.message, err.code);
        return;
      }
      next(err);
    }
  });

  app.get('/api/advisories', async (req, res, next) => {
    try {
      const parsed = AdvisoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        sendError(res, 400, 'Invalid filter query parameters', 'VALIDATION_ERROR', parsed.error.flatten());
        return;
      }
      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        const items = await listSupabaseAdvisories(sbCtx, parsed.data);
        res.json({ advisories: items, count: items.length });
        return;
      }
      const userId = resolveUserId(req);
      const items = listAdvisories(db, userId, parsed.data);
      res.json({ advisories: items, count: items.length });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/advisories/:id', async (req, res, next) => {
    try {
      const id = String(req.params.id);
      if (!UUID_REGEX.test(id)) {
        sendError(res, 400, 'Invalid advisory ID format', 'INVALID_ID');
        return;
      }
      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        const detail = await getSupabaseAdvisoryDetail(sbCtx, id);
        if (!detail) {
          sendError(res, 404, 'Advisory plan not found', 'ADVISORY_NOT_FOUND');
          return;
        }
        res.json(detail);
        return;
      }

      const userId = resolveUserId(req);
      const detail = getAdvisoryDetail(db, userId, id);
      if (!detail) {
        sendError(res, 404, 'Advisory plan not found', 'ADVISORY_NOT_FOUND');
        return;
      }
      res.json(detail);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/advisories/:id/chat', aiRateLimiter, async (req, res, next) => {
    try {
      const id = String(req.params.id);
      if (!UUID_REGEX.test(id)) {
        sendError(res, 400, 'Invalid advisory ID format', 'INVALID_ID');
        return;
      }
      const parsed = FollowUpChatSchema.safeParse(req.body);
      if (!parsed.success) {
        sendError(res, 400, 'Please enter a valid follow-up question', 'VALIDATION_ERROR', parsed.error.flatten());
        return;
      }

      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        const detail = await getSupabaseAdvisoryDetail(sbCtx, id);
        if (!detail) {
          sendError(res, 404, 'Advisory plan not found', 'ADVISORY_NOT_FOUND');
          return;
        }
        const { data: userMessage, error: uErr } = await sbCtx.client
          .from('advisory_messages')
          .insert({ advisory_id: id, role: 'user', content: parsed.data.message })
          .select('*')
          .single();
        if (uErr) throw new Error(`Failed to save message: ${uErr.message}`);

        const meta = detail.input_meta_json ?? {};
        const plotAreaLabel =
          meta.plotArea && meta.areaUnit ? `${meta.plotArea} ${meta.areaUnit}` : 'your field plot';

        const { reply, source } = await generateFollowUpAnswer({
          question: parsed.data.message,
          cropName: detail.crop_name,
          growthStage: detail.growth_stage,
          advisory: detail.ai_response_json,
          weather: detail.weather_snapshot_json,
          history: detail.messages,
          plotAreaLabel,
        });

        const { data: assistantMessage, error: aErr } = await sbCtx.client
          .from('advisory_messages')
          .insert({ advisory_id: id, role: 'assistant', content: reply })
          .select('*')
          .single();
        if (aErr) throw new Error(`Failed to save reply: ${aErr.message}`);

        res.status(201).json({ source, userMessage, assistantMessage });
        return;
      }

      const userId = resolveUserId(req);
      const detail = getAdvisoryDetail(db, userId, id);
      if (!detail) {
        sendError(res, 404, 'Advisory plan not found', 'ADVISORY_NOT_FOUND');
        return;
      }

      const userMsgId = crypto.randomUUID();
      const nowUser = new Date().toISOString();
      db.prepare(`
        INSERT INTO advisory_messages (id, advisory_id, role, content, created_at)
        VALUES (?, ?, 'user', ?, ?)
      `).run(userMsgId, id, parsed.data.message, nowUser);

      const meta = detail.input_meta_json ?? {};
      const plotAreaLabel =
        meta.plotArea && meta.areaUnit ? `${meta.plotArea} ${meta.areaUnit}` : 'your field plot';

      const { reply, source } = await generateFollowUpAnswer({
        question: parsed.data.message,
        cropName: detail.crop_name,
        growthStage: detail.growth_stage,
        advisory: detail.ai_response_json,
        weather: detail.weather_snapshot_json,
        history: detail.messages,
        plotAreaLabel,
      });

      const assistantMsgId = crypto.randomUUID();
      const nowAssistant = new Date().toISOString();
      db.prepare(`
        INSERT INTO advisory_messages (id, advisory_id, role, content, created_at)
        VALUES (?, ?, 'assistant', ?, ?)
      `).run(assistantMsgId, id, reply, nowAssistant);

      res.status(201).json({
        source,
        userMessage: {
          id: userMsgId,
          advisory_id: id,
          role: 'user',
          content: parsed.data.message,
          created_at: nowUser,
        },
        assistantMessage: {
          id: assistantMsgId,
          advisory_id: id,
          role: 'assistant',
          content: reply,
          created_at: nowAssistant,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  app.delete('/api/advisories/:id', async (req, res, next) => {
    try {
      const id = String(req.params.id);
      if (!UUID_REGEX.test(id)) {
        sendError(res, 400, 'Invalid advisory ID format', 'INVALID_ID');
        return;
      }
      const sbCtx = await getSupabaseAuthContext(req);
      if (sbCtx) {
        const deleted = await deleteSupabaseAdvisory(sbCtx, id);
        if (!deleted) {
          sendError(res, 404, 'Advisory plan not found', 'ADVISORY_NOT_FOUND');
          return;
        }
        res.json({ deleted: true, id });
        return;
      }

      const userId = resolveUserId(req);
      const existing = db
        .prepare('SELECT id, image_url FROM advisories WHERE id = ? AND user_id = ?')
        .get(id, userId) as { id: string; image_url: string | null } | undefined;

      if (!existing) {
        sendError(res, 404, 'Advisory plan not found', 'ADVISORY_NOT_FOUND');
        return;
      }
      db.prepare('DELETE FROM advisories WHERE id = ? AND user_id = ?').run(id, userId);
      deleteStoredImage(existing.image_url, uploadDir);
      res.json({ deleted: true, id });
    } catch (err) {
      next(err);
    }
  });

  app.all('/api/*', (_req, res) => {
    sendError(res, 404, 'API endpoint not found', 'NOT_FOUND');
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      sendError(res, 400, 'Invalid request payload', 'VALIDATION_ERROR', err.flatten());
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
      sendError(res, 413, 'Request payload too large (max image size is 5 MB).', 'PAYLOAD_TOO_LARGE');
      return;
    }
    if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 404) {
      sendError(res, 404, 'Resource not found', 'NOT_FOUND');
      return;
    }
    const msg = err instanceof Error ? err.message : 'Unexpected server error';
    sendError(res, 500, msg, 'INTERNAL_ERROR');
  });

  return app;
}
