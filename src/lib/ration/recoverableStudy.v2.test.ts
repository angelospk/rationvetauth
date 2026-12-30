import { beforeAll, describe, expect, it } from 'vitest';
import path from 'node:path';
import glpkFactory from '../glpk.js/dist/glpk.js';
import { loadStudyInputs, runStudy, type LoadedStudyInputs, type StudyResults } from './recoverableStudy.ts';

const INPUTS_PATH = path.resolve(process.cwd(), 'data/recoverable-study/2026-10-v2/inputs.json');
const STARTS = ['MIN_COST', 'MIN_FOOTPRINT', 'INTERMEDIATE'] as const;
const SHOCKS = ['PRICE_SHOCK', 'AVAILABILITY_SHOCK'] as const;
const RESPONSES = ['UNCHANGED', 'MIN_COST', 'MIN_CHANGE'] as const;
const EXPECTED_IDS = [
  'START_MIN_COST',
  'START_MIN_FOOTPRINT',
  'START_INTERMEDIATE',
  ...STARTS.flatMap((start) => SHOCKS.flatMap((shock) => RESPONSES.map((response) => `START_${start}__${shock}__${response}`)))
];

let loaded: LoadedStudyInputs;
let results: StudyResults;

beforeAll(async () => {
  const glpk = await (glpkFactory as unknown as () => Promise<any>)();
  loaded = await loadStudyInputs(INPUTS_PATH);
  results = await runStudy(glpk, loaded);
}, 60_000);

describe('recoverable study v2 design', () => {
  it('uses the audited ME energy metric and includes sunflower meal', () => {
    expect(loaded.requirements.map((r) => r.Title)).toContain('MEswine');
    expect(loaded.requirements.map((r) => r.Title)).not.toContain('DEswine');
    expect(loaded.feeds.map((f) => f.Title)).toEqual([
      'Καλαμπόκι',
      'Κριθάρι',
      'Σιτάρι (μαλακό)',
      'Σόγιας - 44',
      'Ηλίανθου',
      'Μπιζέλι',
      'Ανθρακικό ασβέστιο',
      'Φωσφορικό ασβέστιο 22',
      'Αλάτι'
    ]);
    expect(loaded.inputs.excludedFeeds).toHaveLength(0);
    expect(loaded.feeds.find((feed) => feed.Title === 'Ηλίανθου')?.MEswine).toBe(2543);
  });

  it('has a fixed pre-result shock rule and explicit uncertainty statuses', () => {
    const priceShock = loaded.inputs.shocks.find((shock) => shock.type === 'price');
    const availabilityShock = loaded.inputs.shocks.find((shock) => shock.type === 'availability');
    expect(priceShock?.feed).toBe('Σόγιας - 44');
    expect(priceShock?.multiplier).toBe(1.2);
    expect(availabilityShock?.feed).toBe('Σόγιας - 44');
    expect(availabilityShock?.factor).toBe(0.5);
    expect(loaded.inputs.feedLimits.find((limit) => limit.Title === 'Ηλίανθου')?.high).toBe(15);
    for (const requirement of loaded.inputs.requirements) {
      expect(['sourced', 'provisional', 'unverified']).toContain(requirement.status);
    }
    for (const limit of loaded.inputs.feedLimits) {
      expect(['sourced', 'provisional', 'unverified']).toContain(limit.status);
    }
  });
});

describe('v2 case structure and constraints', () => {
  it('produces exactly 21 unique rows in the preregistered order', () => {
    expect(results.cases.map((row) => row.id)).toEqual(EXPECTED_IDS);
    expect(new Set(results.cases.map((row) => row.id)).size).toBe(21);
    expect(results.compositions).toHaveLength(21);
    expect(results.sensitivity.length).toBeGreaterThanOrEqual(36);
    expect(results.sensitivity.some((row) => row.type === 'energy_floor')).toBe(true);
    expect(results.sensitivity.some((row) => row.type === 'soy_footprint_proxy')).toBe(true);
    expect(results.sensitivity.some((row) => row.type === 'key_cap')).toBe(true);
  });

  it('keeps the footprint cap and one-percent cost rule on every solved response', () => {
    const starts = new Map(results.cases.filter((row) => row.response === 'STARTING').map((row) => [row.startId, row]));
    for (const row of results.cases.filter((caseRow) => caseRow.response !== 'STARTING')) {
      const start = starts.get(row.startId)!;
      if (row.amounts) {
        expect(row.footprintKgPerT).toBeLessThanOrEqual((row.footprintCapKgPerT ?? Infinity) + 1e-6);
        expect(row.amounts.reduce((sum, amount) => sum + amount, 0)).toBeCloseTo(1000, 6);
      }
      if (row.response === 'MIN_CHANGE' && row.status === 'optimal') {
        expect(row.costVsMinCostPct).toBeLessThanOrEqual(1 + 1e-8);
      }
      if (start.status === 'optimal' && row.amounts) {
        expect(row.footprintCapKgPerT).toBeCloseTo(start.footprintKgPerT!, 6);
      }
    }
  });

  it('checks the computed shock costs, nutrient results and change metric', () => {
    const starts = new Map(results.cases.filter((row) => row.response === 'STARTING').map((row) => [row.startId, row]));
    for (const row of results.cases) {
      expect(row.amounts).not.toBeNull();
      expect(row.nutrientsOk).toBe(true);
      expect(row.compliant).toBe(true);
      if (row.response !== 'STARTING') {
        const start = starts.get(row.startId)!;
        expect(row.footprintKgPerT).toBeLessThanOrEqual(row.footprintCapKgPerT! + 1e-6);
        const change = row.amounts!.reduce((sum, amount, index) => sum + Math.abs(amount - start.amounts![index]), 0);
        expect(row.absoluteChangeKgPerT).toBeCloseTo(change, 5);
      }
      const expectedCost = loaded.feeds.reduce((sum, feed, index) => {
        const price = row.shock === 'PRICE_SHOCK' && feed.Title === 'Σόγιας - 44' ? (feed.price as number) * 1.2 : (feed.price as number);
        return sum + price * row.amounts![index];
      }, 0);
      const expectedFootprint = loaded.feeds.reduce((sum, feed, index) => sum + (feed.footprint as number) * row.amounts![index], 0);
      expect(row.costEurPerT).toBeCloseTo(expectedCost, 5);
      expect(row.footprintKgPerT).toBeCloseTo(expectedFootprint, 5);
    }
    const soy = loaded.feeds.find((feed) => feed.Title === 'Σόγιας - 44')!.price as number;
    for (const start of STARTS) {
      const base = starts.get(start)!;
      const shocked = results.cases.find((row) => row.id === `START_${start}__PRICE_SHOCK__UNCHANGED`)!;
      expect(shocked.costEurPerT! - base.costEurPerT!).toBeCloseTo(shocked.soyKgPerT! * soy * 0.2, 5);
    }
  });
});
