import path from 'node:path';
import crypto from 'node:crypto';
import fs from 'node:fs';

function loadDotEnv(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const generatedDevSecret = crypto.randomBytes(32).toString('hex');

const supabaseUrl = process.env.SUPABASE_URL?.trim() || '';
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() || '';

const isVercel = Boolean(process.env.VERCEL);

export const config = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isVercel,
  sqliteDbPath: process.env.SQLITE_DB_PATH
    ? path.resolve(process.cwd(), process.env.SQLITE_DB_PATH)
    : isVercel
      ? '/tmp/agrisense.sqlite'
      : path.resolve(process.cwd(), 'server', 'data', 'agrisense.sqlite'),
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(process.cwd(), process.env.UPLOAD_DIR)
    : isVercel
      ? '/tmp/uploads'
      : path.resolve(process.cwd(), 'server', 'uploads'),
  sessionSecret: process.env.SESSION_SECRET || generatedDevSecret,
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  supabaseUrl,
  supabasePublishableKey,
  isSupabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() || '',
  openaiModel: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
  weatherTimeoutMs: Number(process.env.WEATHER_TIMEOUT_MS ?? 6000),
  llmTimeoutMs: Number(process.env.LLM_TIMEOUT_MS ?? 20000),
  aiTemperature: 0.2 as const,
};
