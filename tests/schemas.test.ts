import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  AiAdvisoryResponseSchema,
  FollowUpChatSchema,
  GenerateAdvisorySchema,
  LeafImagePayloadSchema,
  WeatherQuerySchema,
} from '../shared/schemas.js';
import { MAX_IMAGE_BYTES } from '../shared/constants.js';

describe('Zod Schema Validation', () => {
  it('accepts a valid GenerateAdvisorySchema payload with defaults', () => {
    const result = GenerateAdvisorySchema.safeParse({
      locationName: 'Guntur, Andhra Pradesh',
      latitude: 16.3067,
      longitude: 80.4365,
      soilType: 'Black (Regur)',
      irrigationType: 'Drip',
      cropName: 'Chili',
      growthStage: 'Flowering',
      symptomCategory: ['Visible Insects / Pests'],
      symptomsDescription: 'Curling young leaves with small pale thrips spotted inside flowers.',
    });
    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.plotArea, 1);
      assert.equal(result.data.areaUnit, 'acres');
      assert.equal(result.data.treatmentPreference, 'Integrated (Balanced)');
      assert.equal(result.data.responseLanguage, 'English');
      assert.equal(result.data.budgetTier, 'Low-Cost / Smallholder');
    }
  });

  it('rejects short symptomsDescription and invalid coordinates', () => {
    const bad = GenerateAdvisorySchema.safeParse({
      locationName: 'A',
      latitude: 120,
      longitude: 200,
      plotArea: -2,
      soilType: 'Loamy',
      irrigationType: 'Rain-fed',
      cropName: 'Wheat',
      growthStage: 'Vegetative',
      symptomsDescription: 'too short',
    });
    assert.equal(bad.success, false);
    const fieldErrs = bad.error.flatten().fieldErrors;
    assert.ok(fieldErrs.locationName);
    assert.ok(fieldErrs.latitude);
    assert.ok(fieldErrs.longitude);
    assert.ok(fieldErrs.plotArea);
    assert.ok(fieldErrs.symptomsDescription);
  });

  it('enforces MIME type and 5 MB limit on leafImage payloads', () => {
    const badMime = LeafImagePayloadSchema.safeParse({
      dataUrl: 'data:image/gif;base64,R0lGODlh',
      mimeType: 'image/gif',
      sizeBytes: 128,
    });
    assert.equal(badMime.success, false);

    const tooLarge = LeafImagePayloadSchema.safeParse({
      dataUrl: 'data:image/png;base64,AAAA',
      mimeType: 'image/png',
      sizeBytes: MAX_IMAGE_BYTES + 1,
    });
    assert.equal(tooLarge.success, false);
  });

  it('validates WeatherQuerySchema coercion and bounds', () => {
    const ok = WeatherQuerySchema.safeParse({ lat: '17.385', lon: '78.4867' });
    assert.equal(ok.success, true);
    if (ok.success) {
      assert.equal(ok.data.lat, 17.385);
    }

    const bad = WeatherQuerySchema.safeParse({ lat: '999', lon: 'abc' });
    assert.equal(bad.success, false);
  });

  it('validates AiAdvisoryResponseSchema contract', () => {
    const valid = AiAdvisoryResponseSchema.safeParse({
      summary: 'Moderate leaf spot risk driven by elevated humidity.',
      likely_causes: [
        { name: 'Early blight', confidence: 'High', reasoning: 'Warm humid nights match lesion pattern.' },
      ],
      severity_level: 'Moderate',
      immediate_actions: ['Remove lower infected leaves before evening.'],
      treatment_options: [
        {
          type: 'Organic',
          product_or_practice: 'Neem oil 1500 ppm',
          dosage_guidance: '3 mL/L water',
          timing_notes: 'Spray at dawn',
          safety_interval: '1 day PHI',
        },
      ],
      preventive_checklist: ['Scout twice weekly'],
      when_to_escalate: 'Consult local extension officer if >25% foliage shows lesions.',
    });
    assert.equal(valid.success, true);

    const emptyChat = FollowUpChatSchema.safeParse({ message: ' ' });
    assert.equal(emptyChat.success, false);
  });
});
