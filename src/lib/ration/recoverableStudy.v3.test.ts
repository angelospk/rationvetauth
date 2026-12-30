import { beforeAll, describe, expect, it } from 'vitest';
import path from 'node:path';
import glpkFactory from '../glpk.js/dist/glpk.js';
import {
	loadStudyInputs,
	runStudy,
	type LoadedStudyInputs,
	type StudyResults
} from './recoverableStudy.ts';

const V2_INPUTS_PATH = path.resolve(
	process.cwd(),
	'data/recoverable-study/2026-10-v2/inputs.json'
);
const V3_INPUTS_PATH = path.resolve(
	process.cwd(),
	'data/recoverable-study/2026-10-v3/inputs.json'
);
const STARTS = ['MIN_COST', 'MIN_FOOTPRINT', 'INTERMEDIATE'] as const;
const SHOCKS = ['PRICE_SHOCK', 'AVAILABILITY_SHOCK'] as const;
const RESPONSES = ['UNCHANGED', 'MIN_COST', 'MIN_CHANGE'] as const;
const EXPECTED_IDS = [
	'START_MIN_COST',
	'START_MIN_FOOTPRINT',
	'START_INTERMEDIATE',
	...STARTS.flatMap((start) =>
		SHOCKS.flatMap((shock) =>
			RESPONSES.map((response) => `START_${start}__${shock}__${response}`)
		)
	)
];

let v2Loaded: LoadedStudyInputs;
let v3Loaded: LoadedStudyInputs;
let v3Results: StudyResults;

beforeAll(async () => {
	const glpk = await (glpkFactory as unknown as () => Promise<any>)();
	v2Loaded = await loadStudyInputs(V2_INPUTS_PATH);
	v3Loaded = await loadStudyInputs(V3_INPUTS_PATH);
	v3Results = await runStudy(glpk, v3Loaded);
}, 60_000);

describe('recoverable study v3 inputs match v2 except shocks and sensitivity', () => {
	it('keeps identical feeds, prices, footprints, requirements and caps as v2', () => {
		expect(v3Loaded.feeds).toEqual(v2Loaded.feeds);
		expect(v3Loaded.requirements).toEqual(v2Loaded.requirements);
		expect(
			v3Loaded.inputs.feedLimits.map((l) => ({ Title: l.Title, low: l.low, high: l.high }))
		).toEqual(
			v2Loaded.inputs.feedLimits.map((l) => ({ Title: l.Title, low: l.low, high: l.high }))
		);
	});

	it('targets soft wheat with +20% price shock and 0.5 x 50% = 25% availability cap', () => {
		const priceShock = v3Loaded.inputs.shocks.find((s) => s.type === 'price');
		const availShock = v3Loaded.inputs.shocks.find((s) => s.type === 'availability');
		expect(priceShock?.feed).toBe('Σιτάρι (μαλακό)');
		expect(priceShock?.multiplier).toBe(1.2);
		expect(availShock?.feed).toBe('Σιτάρι (μαλακό)');
		expect(availShock?.factor).toBe(0.5);
		const wheatCap = v3Loaded.inputs.feedLimits.find((l) => l.Title === 'Σιτάρι (μαλακό)')!.high;
		expect(wheatCap).toBe(50);
		expect(wheatCap * (availShock!.factor as number)).toBeCloseTo(25, 10);
	});
});

describe('v3 shocked ingredient comes from inputs (no hardcoded soy)', () => {
	it('labels price_basis, shocked ingredient fields, descriptions and limit checks for soft wheat', () => {
		expect(v3Results.shockedFeed).toBe('Σιτάρι (μαλακό)');
		expect(v3Results.shockedFeedSlug).toBe('wheat');

		const priceRows = v3Results.cases.filter((c) => c.shock === 'PRICE_SHOCK');
		const availRows = v3Results.cases.filter((c) => c.shock === 'AVAILABILITY_SHOCK');
		expect(priceRows.every((c) => c.priceBasis === 'wheat_plus_20pct')).toBe(true);
		expect(availRows.every((c) => c.priceBasis === 'base')).toBe(true);
		expect(priceRows.every((c) => c.shockedMaxPct === 50)).toBe(true);
		expect(availRows.every((c) => c.shockedMaxPct === 25)).toBe(true);

		for (const row of v3Results.cases) {
			expect(row.description.toLowerCase()).not.toContain('soybean');
			if (row.amounts) {
				const wheatIdx = v3Loaded.feeds.findIndex((f) => f.Title === 'Σιτάρι (μαλακό)');
				expect(row.shockedKgPerT).toBeCloseTo(row.amounts[wheatIdx], 6);
			}
		}

		const limitChecks = v3Results.checks.filter((ch) => ch.name === 'wheat_limit');
		expect(limitChecks.length).toBeGreaterThan(0);
		expect(v3Results.checks.some((ch) => ch.name === 'soy_limit')).toBe(false);
	});

	it('applies +20% price shock to soft wheat in unchanged cost calculation', () => {
		const wheatPrice = v3Loaded.feeds.find((f) => f.Title === 'Σιτάρι (μαλακό)')!.price as number;
		const starts = new Map(
			v3Results.cases.filter((c) => c.response === 'STARTING').map((c) => [c.startId, c])
		);
		for (const start of STARTS) {
			const base = starts.get(start)!;
			const shocked = v3Results.cases.find(
				(c) => c.id === `START_${start}__PRICE_SHOCK__UNCHANGED`
			)!;
			expect(shocked.costEurPerT! - base.costEurPerT!).toBeCloseTo(
				shocked.shockedKgPerT! * wheatPrice * 0.2,
				5
			);
		}
	});
});

describe('v3 21 cases, 6-pair summary and protocol sensitivities', () => {
	it('produces exactly 21 cases and all 6 start x shock pair summaries with eligible/useful flags', () => {
		expect(v3Results.cases.map((c) => c.id)).toEqual(EXPECTED_IDS);
		expect(v3Results.compositions).toHaveLength(21);
		expect(v3Results.pairs).toHaveLength(6);

		const minCostPrice = v3Results.pairs.find(
			(p) => p.startId === 'MIN_COST' && p.shock === 'PRICE_SHOCK'
		)!;
		expect(minCostPrice.eligible).toBe(true);
		expect(minCostPrice.useful).toBe(false);
		expect(minCostPrice.minCostMovedKgPerT).toBeCloseTo(
			minCostPrice.minCostAbsChangeKgPerT! / 2,
			6
		);
		expect(minCostPrice.minChangeMovedKgPerT).toBeCloseTo(
			minCostPrice.minChangeAbsChangeKgPerT! / 2,
			6
		);

		const interPrice = v3Results.pairs.find(
			(p) => p.startId === 'INTERMEDIATE' && p.shock === 'PRICE_SHOCK'
		)!;
		expect(interPrice.eligible).toBe(true);
		expect(interPrice.useful).toBe(true);
	});

	it('includes ME 3000 and ME 3100 full-design pairs (both MIN_COST and MIN_CHANGE) and shock magnitude sensitivities', () => {
		for (const floor of [3000, 3100]) {
			const floorRows = v3Results.sensitivity.filter(
				(r) => r.type === 'energy_floor' && r.parameterValue === floor
			);
			expect(floorRows.filter((r) => r.response === 'MIN_COST')).toHaveLength(6);
			expect(floorRows.filter((r) => r.response === 'MIN_CHANGE')).toHaveLength(6);
			const floorPairs = v3Results.energyFloorPairs.filter((p) => p.energyFloor === floor);
			expect(floorPairs).toHaveLength(6);
		}
		expect(
			v3Results.sensitivity.some(
				(r) => r.type === 'price_shock_magnitude' && r.parameterValue === 1.1
			)
		).toBe(true);
		expect(
			v3Results.sensitivity.some(
				(r) => r.type === 'price_shock_magnitude' && r.parameterValue === 1.3
			)
		).toBe(true);
		for (const cap of [40, 30, 20]) {
			expect(
				v3Results.sensitivity.some(
					(r) => r.type === 'availability_cap' && r.parameterValue === cap
				)
			).toBe(true);
		}
	});
});
