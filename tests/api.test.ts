import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createApp } from '../server/app.js';
import { getDb } from '../server/db.js';

// Minimal valid 1x1 PNG buffer (proper magic bytes)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('AgriSense AI REST API', () => {
  let server: Server;
  let baseUrl: string;
  let tmpUploadDir: string;
  let createdId = '';

  before(async () => {
    tmpUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agrisense-test-'));
    const memDb = getDb(':memory:');
    const app = createApp({ db: memDb, uploadDir: tmpUploadDir, skipRateLimit: true });
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpUploadDir, { recursive: true, force: true });
  });

  it('GET /api/health returns service status', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; aiProvider: string };
    assert.equal(body.status, 'ok');
    assert.ok(body.aiProvider);
  });

  it('GET /api/weather rejects invalid coordinates with standardized error JSON', async () => {
    const res = await fetch(`${baseUrl}/api/weather?lat=invalid&lon=999`);
    assert.equal(res.status, 400);
    const body = (await res.json()) as { error: string; code: string };
    assert.equal(body.code, 'VALIDATION_ERROR');
    assert.ok(body.error.length > 0);
  });

  it('POST /api/advisories/generate rejects spoofed image signatures', async () => {
    const res = await fetch(`${baseUrl}/api/advisories/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        locationName: 'Pune, Maharashtra',
        latitude: 18.52,
        longitude: 73.85,
        plotArea: 1,
        areaUnit: 'acres',
        soilType: 'Black (Regur)',
        irrigationType: 'Drip',
        cropName: 'Tomato',
        growthStage: 'Flowering',
        symptomCategory: ['Spots / Lesions'],
        symptomsDescription: 'Dark circular spots spreading on lower tomato leaves after rain.',
        leafImage: {
          dataUrl: `data:image/png;base64,${Buffer.from('NOT_A_REAL_PNG_FILE_CONTENT').toString('base64')}`,
          mimeType: 'image/png',
          sizeBytes: 120,
          fileName: 'fake.png',
        },
      }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'INVALID_IMAGE_SIGNATURE');
  });

  it('runs full lifecycle: generate with PNG -> list/filter -> follow-up chat -> delete + image cleanup', async () => {
    const genRes = await fetch(`${baseUrl}/api/advisories/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        locationName: 'Nashik, Maharashtra',
        latitude: 19.9975,
        longitude: 73.7898,
        plotArea: 2,
        areaUnit: 'acres',
        soilType: 'Loamy',
        irrigationType: 'Drip',
        cropName: 'Onion',
        growthStage: 'Vegetative',
        symptomCategory: ['Spots / Lesions', 'Leaf Discoloration / Yellowing'],
        symptomsDescription: 'Purple-brown spots and yellowing tips appearing across 20% of young onion leaves.',
        leafImage: {
          dataUrl: `data:image/png;base64,${TINY_PNG_BASE64}`,
          mimeType: 'image/png',
          sizeBytes: 70,
          fileName: 'onion-leaf.png',
        },
        treatmentPreference: 'Organic / Natural First',
        responseLanguage: 'English',
        budgetTier: 'Low-Cost / Smallholder',
      }),
    });
    assert.equal(genRes.status, 201);
    const created = (await genRes.json()) as {
      id: string;
      crop_name: string;
      image_url: string;
      ai_response_json: { summary: string; treatment_options: unknown[] };
    };
    createdId = created.id;
    assert.equal(created.crop_name, 'Onion');
    assert.ok(created.image_url.startsWith('/uploads/'));
    assert.ok(created.ai_response_json.treatment_options.length >= 1);

    const savedFileName = path.basename(created.image_url);
    assert.equal(fs.existsSync(path.join(tmpUploadDir, savedFileName)), true);

    // Filter list by crop
    const listRes = await fetch(`${baseUrl}/api/advisories?crop=Onion`);
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as { advisories: Array<{ id: string }>; count: number };
    assert.equal(listBody.count, 1);
    assert.equal(listBody.advisories[0].id, createdId);

    // Follow-up chat
    const chatRes = await fetch(`${baseUrl}/api/advisories/${createdId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'What is the pre-harvest waiting period?' }),
    });
    assert.equal(chatRes.status, 201);
    const chatBody = (await chatRes.json()) as { assistantMessage: { content: string } };
    assert.ok(chatBody.assistantMessage.content.length > 20);

    // Delete & verify image file cleanup
    const delRes = await fetch(`${baseUrl}/api/advisories/${createdId}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal(fs.existsSync(path.join(tmpUploadDir, savedFileName)), false);

    // Verify 404 after delete
    const missingRes = await fetch(`${baseUrl}/api/advisories/${createdId}`);
    assert.equal(missingRes.status, 404);
  });

  it('returns 400 on malformed UUID and 404 on unknown API routes', async () => {
    const badId = await fetch(`${baseUrl}/api/advisories/not-a-uuid`);
    assert.equal(badId.status, 400);
    const badIdBody = (await badId.json()) as { code: string };
    assert.equal(badIdBody.code, 'INVALID_ID');

    const unknown = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(unknown.status, 404);
    const unknownBody = (await unknown.json()) as { code: string };
    assert.equal(unknownBody.code, 'NOT_FOUND');
  });

  it('supports user registration, duplicate email 409, and login checks', async () => {
    const regPayload = {
      full_name: 'Priya Nair',
      email: 'priya@example.com',
      password: 'StrongPassword123',
      location_name: 'Coimbatore, Tamil Nadu',
      latitude: 11.0168,
      longitude: 76.9558,
      default_unit: 'acres',
      preferred_language: 'ta',
      primary_soil_type: 'Red',
      farm_size: 3.5,
    };

    const r1 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(regPayload),
    });
    assert.equal(r1.status, 201);

    const rDup = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(regPayload),
    });
    assert.equal(rDup.status, 409);

    const rBadLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'priya@example.com', password: 'WrongPassword!' }),
    });
    assert.equal(rBadLogin.status, 401);
  });
});
