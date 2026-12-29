import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AdvisoryDetail,
  AdvisoryMessage,
  AdvisoryRecord,
  FarmPlot,
  Profile,
} from '../shared/schemas.js';
import { config } from './config.js';
import { buildFallbackWeather } from './weatherService.js';
import { generateDeterministicAdvisory } from './agronomyEngine.js';

export const GUEST_PROFILE_ID = '00000000-0000-4000-8000-000000000001';

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;
  const dbPath = customPath ?? config.sqliteDbPath;
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  initSchema(db);
  seedGuestDemoIfEmpty(db);
  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      location_name TEXT NOT NULL DEFAULT '',
      latitude REAL NOT NULL DEFAULT 17.385,
      longitude REAL NOT NULL DEFAULT 78.4867,
      default_unit TEXT NOT NULL DEFAULT 'acres' CHECK (default_unit IN ('acres', 'hectares')),
      preferred_language TEXT NOT NULL DEFAULT 'en',
      primary_soil_type TEXT NOT NULL DEFAULT 'Loamy',
      farm_size REAL NOT NULL DEFAULT 2.5,
      is_guest INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS auth_credentials (
      user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS farm_plots (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      plot_name TEXT NOT NULL,
      area_value REAL NOT NULL CHECK (area_value > 0),
      area_unit TEXT NOT NULL CHECK (area_unit IN ('acres', 'hectares', 'sq_meters')),
      soil_type TEXT NOT NULL,
      irrigation_type TEXT NOT NULL,
      previous_crop TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS advisories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      plot_id TEXT REFERENCES farm_plots(id) ON DELETE SET NULL,
      crop_name TEXT NOT NULL,
      growth_stage TEXT NOT NULL,
      symptoms_text TEXT NOT NULL,
      image_url TEXT,
      severity_level TEXT NOT NULL CHECK (severity_level IN ('Low', 'Moderate', 'High')),
      ai_response_json TEXT NOT NULL,
      weather_snapshot_json TEXT NOT NULL,
      input_meta_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS advisory_messages (
      id TEXT PRIMARY KEY,
      advisory_id TEXT NOT NULL REFERENCES advisories(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_farm_plots_user ON farm_plots(user_id);
    CREATE INDEX IF NOT EXISTS idx_advisories_user_created ON advisories(user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_advisories_severity ON advisories(severity_level);
    CREATE INDEX IF NOT EXISTS idx_advisory_messages_advisory ON advisory_messages(advisory_id, created_at ASC);
  `);
}

function seedGuestDemoIfEmpty(db: DatabaseSync): void {
  const existing = db.prepare('SELECT id FROM profiles WHERE id = ?').get(GUEST_PROFILE_ID) as
    | { id: string }
    | undefined;
  if (existing) return;

  db.prepare(`
    INSERT INTO profiles (id, full_name, location_name, latitude, longitude, default_unit, preferred_language, primary_soil_type, farm_size, is_guest)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `).run(
    GUEST_PROFILE_ID,
    'Guest Grower (Demo Farm)',
    'Warangal, Telangana',
    17.9689,
    79.5941,
    'acres',
    'en',
    'Black (Regur)',
    4.5
  );

  const plotAId = '00000000-0000-4000-8000-000000000101';
  const plotBId = '00000000-0000-4000-8000-000000000102';

  db.prepare(`
    INSERT INTO farm_plots (id, user_id, plot_name, area_value, area_unit, soil_type, irrigation_type, previous_crop)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(plotAId, GUEST_PROFILE_ID, 'North Canal Block', 2.5, 'acres', 'Alluvial', 'Flood / Canal', 'Groundnut');

  db.prepare(`
    INSERT INTO farm_plots (id, user_id, plot_name, area_value, area_unit, soil_type, irrigation_type, previous_crop)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(plotBId, GUEST_PROFILE_ID, 'Ridge Drip Plot', 2.0, 'acres', 'Black (Regur)', 'Drip', 'Cotton');

  const weatherSnapshot = buildFallbackWeather(
    17.9689,
    79.5941,
    'Warangal, Telangana',
    'Demo snapshot — live weather loads automatically on the Weather & Alerts view.'
  );

  const seedSamples = [
    {
      id: '00000000-0000-4000-8000-000000000201',
      plotId: plotBId,
      cropName: 'Chili',
      growthStage: 'Flowering' as const,
      symptoms: ['Visible Insects / Pests', 'Leaf Discoloration / Yellowing'] as const,
      desc: 'Upper leaves are curling upward with mild yellowing along the edges; spotted tiny pale thrips inside flowers across about 15% of the plot. Last spray was plain water 10 days ago.',
      soilType: 'Black (Regur)' as const,
      irrigationType: 'Drip' as const,
      area: 2.0,
      daysAgo: 1,
    },
    {
      id: '00000000-0000-4000-8000-000000000202',
      plotId: plotAId,
      cropName: 'Rice / Paddy',
      growthStage: 'Vegetative' as const,
      symptoms: ['Spots / Lesions'] as const,
      desc: 'Diamond-shaped grey-brown spots with dark margins appearing on older leaves near the shaded canal edge after humid nights.',
      soilType: 'Alluvial' as const,
      irrigationType: 'Flood / Canal' as const,
      area: 2.5,
      daysAgo: 3,
    },
    {
      id: '00000000-0000-4000-8000-000000000203',
      plotId: plotBId,
      cropName: 'Tomato',
      growthStage: 'Fruiting / Grain Filling' as const,
      symptoms: ['Soil / Nutrient Planning (No Symptoms)'] as const,
      desc: 'Plants look healthy overall; seeking balanced split nutrient guidance and calcium-boron schedule during active fruiting.',
      soilType: 'Black (Regur)' as const,
      irrigationType: 'Drip' as const,
      area: 1.0,
      daysAgo: 6,
    },
  ];

  const insertAdvisory = db.prepare(`
    INSERT INTO advisories (id, user_id, plot_id, crop_name, growth_stage, symptoms_text, image_url, severity_level, ai_response_json, weather_snapshot_json, input_meta_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)
  `);

  for (const s of seedSamples) {
    const input = {
      plotId: s.plotId,
      locationName: 'Warangal, Telangana',
      latitude: 17.9689,
      longitude: 79.5941,
      plotArea: s.area,
      areaUnit: 'acres' as const,
      soilType: s.soilType,
      irrigationType: s.irrigationType,
      cropName: s.cropName,
      growthStage: s.growthStage,
      plantingDate: '',
      previousCrop: 'Groundnut',
      symptomCategory: [...s.symptoms],
      symptomsDescription: s.desc,
      treatmentPreference: 'Integrated (Balanced)' as const,
      responseLanguage: 'English' as const,
      budgetTier: 'Low-Cost / Smallholder' as const,
    };
    const ai = generateDeterministicAdvisory(
      input,
      weatherSnapshot,
      'Sample seeded advisory for Guest Demo workspace.'
    );
    const createdAt = new Date(Date.now() - s.daysAgo * 86400_000).toISOString();
    insertAdvisory.run(
      s.id,
      GUEST_PROFILE_ID,
      s.plotId,
      s.cropName,
      s.growthStage,
      s.desc,
      ai.severity_level,
      JSON.stringify(ai),
      JSON.stringify(weatherSnapshot),
      JSON.stringify({
        locationName: input.locationName,
        plotArea: input.plotArea,
        areaUnit: input.areaUnit,
        soilType: input.soilType,
        irrigationType: input.irrigationType,
        symptomCategory: input.symptomCategory,
        treatmentPreference: input.treatmentPreference,
        budgetTier: input.budgetTier,
        responseLanguage: input.responseLanguage,
      }),
      createdAt
    );
  }

  // Add one sample follow-up message thread on the first demo advisory
  db.prepare(`
    INSERT INTO advisory_messages (id, advisory_id, role, content, created_at)
    VALUES (?, ?, 'user', ?, ?)
  `).run(
    crypto.randomUUID(),
    seedSamples[0].id,
    'Can I start with organic neem oil and sticky traps before trying any chemical spray?',
    new Date(Date.now() - 20 * 3600_000).toISOString()
  );

  db.prepare(`
    INSERT INTO advisory_messages (id, advisory_id, role, content, created_at)
    VALUES (?, ?, 'assistant', ?, ?)
  `).run(
    crypto.randomUUID(),
    seedSamples[0].id,
    'Yes — starting with 12–15 blue/yellow sticky traps per acre and evening sprays of Neem Oil (3–5 mL/L water) is a strong first step for moderate thrips pressure. Re-scout 4–5 days later; escalate to targeted biological/chemical options only if flower damage continues rising.',
    new Date(Date.now() - 19 * 3600_000).toISOString()
  );
}

// Helper mappers
function mapProfileRow(row: Record<string, unknown>): Profile {
  return {
    id: String(row.id),
    full_name: String(row.full_name),
    location_name: String(row.location_name ?? ''),
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    default_unit: (row.default_unit === 'hectares' ? 'hectares' : 'acres'),
    preferred_language: String(row.preferred_language ?? 'en') as Profile['preferred_language'],
    primary_soil_type: String(row.primary_soil_type ?? 'Loamy') as Profile['primary_soil_type'],
    farm_size: Number(row.farm_size ?? 2),
    is_guest: Boolean(row.is_guest),
    created_at: String(row.created_at),
  };
}

function mapAdvisoryRow(row: Record<string, unknown>): AdvisoryRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    plot_id: row.plot_id ? String(row.plot_id) : null,
    crop_name: String(row.crop_name),
    growth_stage: String(row.growth_stage),
    symptoms_text: String(row.symptoms_text),
    image_url: row.image_url ? String(row.image_url) : null,
    severity_level: String(row.severity_level) as AdvisoryRecord['severity_level'],
    ai_response_json: JSON.parse(String(row.ai_response_json)),
    weather_snapshot_json: JSON.parse(String(row.weather_snapshot_json)),
    input_meta_json: JSON.parse(String(row.input_meta_json ?? '{}')),
    created_at: String(row.created_at),
  };
}

export function getProfileById(db: DatabaseSync, id: string): Profile | null {
  const row = db.prepare('SELECT * FROM profiles WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapProfileRow(row) : null;
}

export function getPlotsByUser(db: DatabaseSync, userId: string): FarmPlot[] {
  const rows = db
    .prepare('SELECT * FROM farm_plots WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    user_id: String(r.user_id),
    plot_name: String(r.plot_name),
    area_value: Number(r.area_value),
    area_unit: String(r.area_unit) as FarmPlot['area_unit'],
    soil_type: String(r.soil_type) as FarmPlot['soil_type'],
    irrigation_type: String(r.irrigation_type) as FarmPlot['irrigation_type'],
    previous_crop: String(r.previous_crop ?? ''),
    created_at: String(r.created_at),
  }));
}

export function listAdvisories(
  db: DatabaseSync,
  userId: string,
  filters: { crop?: string; severity?: string; search?: string }
): AdvisoryRecord[] {
  const clauses: string[] = ['user_id = ?'];
  const params: Array<string | number> = [userId];

  if (filters.crop) {
    clauses.push('LOWER(crop_name) LIKE ?');
    params.push(`%${filters.crop.toLowerCase()}%`);
  }
  if (filters.severity) {
    clauses.push('severity_level = ?');
    params.push(filters.severity);
  }
  if (filters.search) {
    clauses.push('(LOWER(crop_name) LIKE ? OR LOWER(symptoms_text) LIKE ? OR LOWER(ai_response_json) LIKE ?)');
    const term = `%${filters.search.toLowerCase()}%`;
    params.push(term, term, term);
  }

  const sql = `SELECT * FROM advisories WHERE ${clauses.join(' AND ')} ORDER BY created_at DESC`;
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  return rows.map(mapAdvisoryRow);
}

export function getAdvisoryDetail(
  db: DatabaseSync,
  userId: string,
  advisoryId: string
): AdvisoryDetail | null {
  const row = db
    .prepare('SELECT * FROM advisories WHERE id = ? AND user_id = ?')
    .get(advisoryId, userId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const msgRows = db
    .prepare('SELECT * FROM advisory_messages WHERE advisory_id = ? ORDER BY created_at ASC')
    .all(advisoryId) as Array<Record<string, unknown>>;

  const messages: AdvisoryMessage[] = msgRows.map((m) => ({
    id: String(m.id),
    advisory_id: String(m.advisory_id),
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content),
    created_at: String(m.created_at),
  }));

  return {
    ...mapAdvisoryRow(row),
    messages,
  };
}
