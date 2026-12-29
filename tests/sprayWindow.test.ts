import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeSprayWindow, evaluateSprayDay, toAcres } from '../shared/sprayWindow.js';
import type { DailyForecast } from '../shared/schemas.js';

describe('Spray Window Calculator', () => {
  it('rates calm, dry, mild days as Optimal', () => {
    const day: DailyForecast = {
      date: '2026-07-01',
      tempMaxC: 29,
      tempMinC: 21,
      rainProbPct: 5,
      precipitationMm: 0,
      humidityPct: 58,
      windSpeedKmh: 8,
      weatherCode: 1,
      condition: 'Partly Cloudy',
    };
    const slot = evaluateSprayDay(day, true);
    assert.equal(slot.rating, 'Optimal');
    assert.equal(slot.label, 'Today');
    assert.ok(slot.score >= 75);
  });

  it('rates high rain and strong wind as Avoid', () => {
    const day: DailyForecast = {
      date: '2026-07-02',
      tempMaxC: 31,
      tempMinC: 24,
      rainProbPct: 80,
      precipitationMm: 14.5,
      humidityPct: 90,
      windSpeedKmh: 28,
      weatherCode: 61,
      condition: 'Rain',
    };
    const slot = evaluateSprayDay(day, false);
    assert.equal(slot.rating, 'Avoid');
    assert.ok(slot.score < 45);
    assert.equal(slot.recommendedHours, 'Delay spraying today');
  });

  it('selects the highest-scoring day as bestDay across a 7-day forecast', () => {
    const rainy: DailyForecast = {
      date: '2026-07-01',
      tempMaxC: 30,
      tempMinC: 23,
      rainProbPct: 75,
      precipitationMm: 8,
      humidityPct: 88,
      windSpeedKmh: 20,
      weatherCode: 61,
      condition: 'Rain',
    };
    const ideal: DailyForecast = {
      date: '2026-07-03',
      tempMaxC: 28,
      tempMinC: 20,
      rainProbPct: 10,
      precipitationMm: 0,
      humidityPct: 55,
      windSpeedKmh: 7,
      weatherCode: 0,
      condition: 'Clear Sky',
    };
    const summary = computeSprayWindow([rainy, rainy, ideal]);
    assert.equal(summary.currentRating, 'Avoid');
    assert.equal(summary.bestDay.date, '2026-07-03');
    assert.equal(summary.bestDay.rating, 'Optimal');
  });

  it('converts hectares and square meters accurately to acres', () => {
    assert.ok(Math.abs(toAcres(1, 'hectares') - 2.47105) < 0.001);
    assert.ok(Math.abs(toAcres(4046.856, 'sq_meters') - 1) < 0.001);
    assert.equal(toAcres(3.5, 'acres'), 3.5);
  });
});
