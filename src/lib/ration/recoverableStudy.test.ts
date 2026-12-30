import { describe, it, expect, beforeAll } from 'vitest';
import path from 'node:path';
import glpkFactory from '../glpk.js/dist/glpk.js';
import {
	loadStudyInputs,
	buildLoadedStudyInputs,
	runStudy,
	type LoadedStudyInputs,
	type StudyInputs,
	type StudyResults,
	type CaseResult
} from './recoverableStudy.ts';

const INPUTS_PATH = path.resolve(
	process.cwd(),
	'data/recoverable-study/2026-10-provisional/inputs.json'
);
const ALLOWED_STATUSES = new Set(['sourced', 'provisional', 'unverified']);
const STARTS = ['MIN_COST', 'MIN_FOOTPRINT', 'INTERMEDIATE'] as const;
const SHOCKS = ['PRICE_SHOCK', 'AVAILABILITY_SHOCK'] as const;
const RESPONSES = ['UNCHANGED', 'MIN_COST', 'MIN_CHANGE'] as const;
const EXPECTED_IDS = [
	'START_MIN_COST',
	'START_MIN_FOOTPRINT',
	'START_INTERMEDIATE',
	...STARTS.flatMap((s) =>
		SHOCKS.flatMap((sh) => RESPONSES.map((r) => `START_${s}__${sh}__${r}`))
	)
];

let glpk: any;
let loaded: LoadedStudyInputs;
let results: StudyResults;

beforeAll(async () => {
	glpk = await (glpkFactory as unknown as () => Promise<any>)();
	loaded = await loadStudyInputs(INPUTS_PATH);
	results = await runStudy(glpk, loaded);
}, 60_000);

const caseById = (id: string): CaseResult => {
	const row = results.cases.find((c) => c.id === id);
	if (!row) throw new Error(`missing case ${id}`);
	return row;
};

describe('recoverableStudy inputs', () => {
	it('resolves the five base feeds plus three minerals and excludes sunflower meal', () => {
		expect(loaded.feeds.map((f) => f.Title)).toEqual([
			'Καλαμπόκι',
			'Κριθάρι',
			'Σιτάρι (μαλακό)',
			'Σόγιας - 44',
			'Μπιζέλι',
			'Ανθρακικό ασβέστιο',
			'Φωσφορικό ασβέστιο 22',
			'Αλάτι'
		]);
		expect(loaded.inputs.excludedFeeds.map((f) => f.Title)).toEqual(['Ηλίανθου']);
		expect(loaded.inputs.excludedFeeds[0].status).toContain('excluded');
		const required = loaded.requirements.map((r) => r.Title);
		for (const feed of loaded.feeds) {
			expect(Number.isFinite(feed.price)).toBe(true);
			expect(Number.isFinite(feed.footprint)).toBe(true);
			for (const key of required) {
				expect(Number.isFinite(feed[key]), `${feed.Title} ${key}`).toBe(true);
			}
		}
	});

	it('converts the whole requirement vector from 90% DM to as-fed by 870/900', () => {
		const factor = 870 / 900;
		const raw = new Map(
			loaded.inputs.requirements.map((r) => [r.Title, r.rawValue] as const)
		);
		for (const req of loaded.requirements) {
			expect(req.type).toBe('>');
			expect(req.value).toBeCloseTo((raw.get(req.Title) as number) * factor, 10);
		}
		expect(loaded.requirements.find((r) => r.Title === 'DEswine')!.value).toBeCloseTo(
			3402 * factor,
			8
		);
		const reqMeta = loaded.inputs.requirements;
		const limitMeta = loaded.inputs.feedLimits;
		expect(reqMeta.every((r) => ALLOWED_STATUSES.has(r.status))).toBe(true);
		expect(limitMeta.every((l) => ALLOWED_STATUSES.has(l.status))).toBe(true);
		expect(loaded.inputs.minerals.every((m) => ALLOWED_STATUSES.has(m.price.status))).toBe(true);
	});

	it('stops on a missing required nutrient instead of letting the solver use zero', () => {
		const bad = structuredClone(loaded.inputs) as StudyInputs;
		(bad.minerals[0].nutrients as Record<string, number | null>).Lysine = null;
		expect(() => buildLoadedStudyInputs(bad, loaded.snapshot)).toThrow(/Lysine/);
	});

	it('has a fixed availability rule: 50% of the baseline soybean-meal cap', () => {
		const shock = loaded.inputs.shocks.find((s) => s.type === 'availability')!;
		const baseline = loaded.inputs.feedLimits.find((l) => l.Title === shock.feed)!;
		expect(baseline.high).toBe(30);
		expect(shock.factor).toBe(0.5);
		expect(baseline.high * (shock.factor as number)).toBeCloseTo(15, 10);
		expect(loaded.inputs.costTolerancePct.value).toBe(1);
	});
});

describe('21 cases: count and ids', () => {
	it('produces exactly the 21 unique case ids in a deterministic order', () => {
		expect(results.cases).toHaveLength(21);
		expect(results.cases.map((c) => c.id)).toEqual(EXPECTED_IDS);
		expect(new Set(results.cases.map((c) => c.id)).size).toBe(21);
		expect(results.compositions).toHaveLength(21);
		expect(results.compositions.map((c) => c.caseId)).toEqual(EXPECTED_IDS);
	});

	it('has 3 starting rows, 7 rows per start ration and 9 rows per shock', () => {
		const starts = results.cases.filter((c) => c.response === 'STARTING');
		expect(starts).toHaveLength(3);
		expect(starts.map((c) => c.id)).toEqual([
			'START_MIN_COST',
			'START_MIN_FOOTPRINT',
			'START_INTERMEDIATE'
		]);
		for (const start of starts) expect(start.status).toBe('optimal');
		for (const s of STARTS) {
			expect(results.cases.filter((c) => c.startId === s)).toHaveLength(7);
		}
		for (const sh of SHOCKS) {
			expect(results.cases.filter((c) => c.shock === sh)).toHaveLength(9);
		}
	});

	it('keeps sensitivity runs out of the 21 cases', () => {
		expect(results.sensitivity).toHaveLength(36);
		expect(results.sensitivity.every((r) => r.id.startsWith('SENS_'))).toBe(true);
		expect(
			results.sensitivity.some((r) => results.cases.some((c) => c.id === r.id))
		).toBe(false);
	});
});

describe('both shocks and the availability rule', () => {
	it('applies cost shock in all price-shock responses and base prices otherwise', () => {
		const priceRows = results.cases.filter((c) => c.shock === 'PRICE_SHOCK');
		const availRows = results.cases.filter((c) => c.shock === 'AVAILABILITY_SHOCK');
		expect(priceRows).toHaveLength(9);
		expect(availRows).toHaveLength(9);
		expect(priceRows.every((c) => c.priceBasis === 'soy_plus_20pct')).toBe(true);
		expect(availRows.every((c) => c.priceBasis === 'base')).toBe(true);
		expect(priceRows.every((c) => c.soyMaxPct === 30)).toBe(true);
		expect(availRows.every((c) => c.soyMaxPct === 15)).toBe(true);

		const soyPrice = loaded.feeds.find((f) => f.Title === 'Σόγιας - 44')!.price as number;
		const startCost = caseById('START_MIN_COST').costEurPerT!;
		const unchanged = caseById('START_MIN_COST__PRICE_SHOCK__UNCHANGED');
		expect(unchanged.status).toBe('unchanged');
		expect(unchanged.costEurPerT! - startCost).toBeCloseTo(
			unchanged.soyKgPerT! * soyPrice * 0.2,
			6
		);
		// all three responses use the shocked price, not only min-cost
		for (const response of RESPONSES) {
			const row = caseById(`START_MIN_COST__PRICE_SHOCK__${response}`);
			if (row.costEurPerT !== null) {
				const base = caseById('START_MIN_COST').costEurPerT!;
				expect(row.costEurPerT!).toBeGreaterThan(base - 1e-9);
			}
		}
	});

	it('evaluates the unchanged mix against the availability cap instead of assuming it is compliant', () => {
		for (const start of STARTS) {
			const row = caseById(`START_${start}__AVAILABILITY_SHOCK__UNCHANGED`);
			expect(row.status).toBe('unchanged');
			expect(row.amounts).not.toBeNull();
			expect(row.soyWithinLimit).toBe(row.soyKgPerT! <= row.soyMaxPct! * 10 + 1e-6);
			expect(row.compliant).toBe(
				Boolean(row.nutrientsOk && row.footprintOk && row.soyWithinLimit)
			);
		}
	});
});

describe('footprint cap', () => {
	it('caps every re-optimisation and unchanged response at the starting ration footprint', () => {
		const startById = new Map(
			results.cases.filter((c) => c.response === 'STARTING').map((c) => [c.startId, c])
		);
		for (const row of results.cases.filter((c) => c.response !== 'STARTING')) {
			const start = startById.get(row.startId)!;
			expect(row.footprintCapKgPerT!).toBeCloseTo(start.footprintKgPerT!, 6);
			if (row.amounts) {
				expect(row.footprintKgPerT!).toBeLessThanOrEqual(row.footprintCapKgPerT! + 1e-6);
			}
		}
	});

	it('sets the intermediate starting ration cap to the midpoint of the two extreme footprints', () => {
		const cheap = caseById('START_MIN_COST');
		const green = caseById('START_MIN_FOOTPRINT');
		const mid = caseById('START_INTERMEDIATE');
		expect(cheap.footprintCapKgPerT).toBeNull();
		expect(green.footprintCapKgPerT).toBeNull();
		expect(mid.status).toBe('optimal');
		expect(mid.footprintCapKgPerT!).toBeCloseTo(
			(cheap.footprintKgPerT! + green.footprintKgPerT!) / 2,
			6
		);
		expect(mid.footprintKgPerT!).toBeLessThanOrEqual(mid.footprintCapKgPerT! + 1e-6);
	});

	it('runs the +5% footprint-cap sensitivity on both re-optimisations only', () => {
		const rows = results.sensitivity.filter((r) => r.type === 'footprint_cap_plus_5pct');
		expect(rows).toHaveLength(12);
		expect(rows.every((r) => r.response === 'MIN_COST' || r.response === 'MIN_CHANGE')).toBe(
			true
		);
		const startById = new Map(
			results.cases.filter((c) => c.response === 'STARTING').map((c) => [c.startId, c])
		);
		for (const row of rows) {
			const start = startById.get(row.startId)!;
			expect(row.parameterValue).toBe(1.05);
			expect(row.footprintCapKgPerT!).toBeCloseTo(start.footprintKgPerT! * 1.05, 6);
			if (row.costEurPerT !== null) {
				expect(row.footprintKgPerT!).toBeLessThanOrEqual(
					row.footprintCapKgPerT! + 1e-6
				);
			}
		}
	});
});

describe('1% cost cap', () => {
	it('caps every optimal minimum-change response at 1% above the min-cost re-optimisation', () => {
		for (const start of STARTS) {
			for (const shock of SHOCKS) {
				const minCost = caseById(`START_${start}__${shock}__MIN_COST`);
				const minChange = caseById(`START_${start}__${shock}__MIN_CHANGE`);
				if (minCost.status === 'optimal' && minChange.status === 'optimal') {
					expect(minChange.costLimitEurPerT!).toBeCloseTo(
						minCost.costEurPerT! * 1.01,
						8
					);
					expect(minChange.costEurPerT!).toBeLessThanOrEqual(
						minChange.costLimitEurPerT! + 1e-6
					);
					expect(minChange.costVsMinCostPct!).toBeLessThanOrEqual(1 + 1e-9);
				} else {
					// no feasible min-cost baseline => no feasible minimum-change response
					expect(minCost.status).not.toBe('optimal');
					expect(minChange.status).not.toBe('optimal');
				}
			}
		}
	});

	it('runs the 0.5/1/2/5% cost-tolerance sensitivity with the matching cap', () => {
		const rows = results.sensitivity.filter((r) => r.type === 'cost_tolerance_pct');
		expect(rows).toHaveLength(24);
		expect([...new Set(rows.map((r) => r.parameterValue))].sort((a, b) => a - b)).toEqual([
			0.5, 1, 2, 5
		]);
		for (const row of rows) {
			const minCost = caseById(`START_${row.startId}__${row.shock}__MIN_COST`);
			if (minCost.status === 'optimal') {
				expect(row.costLimitEurPerT!).toBeCloseTo(
					minCost.costEurPerT! * (1 + row.parameterValue / 100),
					8
				);
				if (row.status === 'optimal') {
					expect(row.costEurPerT!).toBeLessThanOrEqual(row.costLimitEurPerT! + 1e-6);
					expect(row.costVsMinCostPct!).toBeLessThanOrEqual(row.parameterValue + 1e-9);
				}
			} else {
				expect(row.status).not.toBe('optimal');
			}
		}
	});
});

describe('mass balance and independent arithmetic', () => {
	it('has 1,000 kg in every solved/evaluated composition', () => {
		for (const row of results.cases) {
			const comp = results.compositions.find((c) => c.caseId === row.id)!;
			if (row.amounts) {
				expect(row.amounts).toHaveLength(loaded.feeds.length);
				expect(row.amounts.reduce((s, a) => s + a, 0)).toBeCloseTo(1000, 6);
				expect(row.batchMassKg!).toBeCloseTo(1000, 6);
				expect(comp.amounts).not.toBeNull();
				expect(comp.totalKg!).toBeCloseTo(1000, 6);
			} else {
				expect(comp.amounts).toBeNull();
				expect(comp.totalKg).toBeNull();
			}
		}
	});

	it('recomputes cost, footprint and nutrients from compositions and inputs', () => {
		const soyIndex = loaded.feeds.findIndex((f) => f.Title === 'Σόγιας - 44');
		for (const row of results.cases) {
			if (!row.amounts) continue;
			const amounts = row.amounts;
			const priceShock = row.shock === 'PRICE_SHOCK';
			const cost = loaded.feeds.reduce((sum, feed, i) => {
				const price = priceShock && i === soyIndex ? (feed.price as number) * 1.2 : (feed.price as number);
				return sum + price * amounts[i];
			}, 0);
			expect(row.costEurPerT!).toBeCloseTo(cost, 6);
			const footprint = loaded.feeds.reduce(
				(sum, feed, i) => sum + (feed.footprint as number) * amounts[i],
				0
			);
			expect(row.footprintKgPerT!).toBeCloseTo(footprint, 6);
			for (const req of loaded.requirements) {
				const achieved =
					loaded.feeds.reduce(
						(sum, feed, i) => sum + (feed[req.Title] as number) * amounts[i],
						0
					) / 1000;
				expect(row.nutrients[req.Title]!).toBeCloseTo(achieved, 6);
			}
			expect(row.nutrientsOk).toBe(
				loaded.requirements.every((req) => {
					const achieved = row.nutrients[req.Title]!;
					return achieved >= req.value - 1e-6 * Math.max(1, Math.abs(req.value));
				})
			);
		}
	});
});

describe('change metrics', () => {
	it('computes absolute change and moved kg from the starting composition', () => {
		const startById = new Map(
			results.cases
				.filter((c) => c.response === 'STARTING')
				.map((c) => [c.startId, c.amounts!])
		);
		for (const row of results.cases) {
			if (row.response === 'STARTING') {
				expect(row.absoluteChangeKgPerT).toBe(0);
				expect(row.movedKgPerT).toBe(0);
				continue;
			}
			if (!row.amounts) continue;
			const ref = startById.get(row.startId)!;
			const absolute = row.amounts.reduce(
				(sum, amount, i) => sum + Math.abs(amount - ref[i]),
				0
			);
			expect(row.absoluteChangeKgPerT!).toBeCloseTo(absolute, 6);
			expect(row.movedKgPerT!).toBeCloseTo(absolute / 2, 6);
			if (row.response === 'UNCHANGED') {
				expect(row.absoluteChangeKgPerT).toBe(0);
				expect(row.movedKgPerT).toBe(0);
			}
			const same =
				row.amounts.every((amount, i) => Math.abs(amount - ref[i]) <= 1e-6);
			expect(row.sameAsStart).toBe(same);
		}
	});
});

describe('checks sheet data', () => {
	it('records nutrient, footprint, mass and availability checks per case', () => {
		for (const row of results.cases) {
			const checks = results.checks.filter((ch) => ch.caseId === row.id);
			if (!row.amounts) {
				expect(
					checks.some(
						(ch) =>
							ch.group === 'solve' &&
							ch.ok === false &&
							typeof ch.detail === 'string' &&
							ch.detail === row.reason
					)
				).toBe(true);
				continue;
			}
			for (const req of loaded.requirements) {
				const ch = checks.find(
					(c) => c.group === 'nutrient' && c.name === req.Title
				)!;
				expect(ch).toBeDefined();
				expect(ch.target as number).toBeCloseTo(req.value, 8);
				expect(ch.achieved as number).toBeCloseTo(row.nutrients[req.Title]!, 6);
			}
			expect(checks.find((c) => c.name === 'footprint_cap')!.ok).toBe(row.footprintOk);
			expect(checks.find((c) => c.name === 'batch_mass')!.ok).toBe(true);
			expect(checks.find((c) => c.name === 'soy_limit')!.ok).toBe(row.soyWithinLimit);
			if (row.response === 'MIN_CHANGE' && row.status === 'optimal') {
				const cap = checks.find((c) => c.name === 'cost_cap')!;
				expect(cap.target as number).toBeCloseTo(row.costLimitEurPerT!, 8);
				expect(cap.achieved as number).toBeCloseTo(row.costEurPerT!, 6);
				expect(cap.ok).toBe(true);
			}
		}
	});
});

describe('infeasible handling', () => {
	it('keeps infeasible rows in the 21 with status and reason, and flags non-compliant unchanged mixes', async () => {
		const bad = structuredClone(loaded.inputs) as StudyInputs;
		const availability = bad.shocks.find((s) => s.type === 'availability')!;
		availability.factor = 0.01; // 0.3% soy cap: re-optimisation is infeasible
		const badLoaded = buildLoadedStudyInputs(bad, loaded.snapshot);
		const badResults = await runStudy(glpk, badLoaded);

		expect(badResults.cases).toHaveLength(21);
		expect(badResults.cases.map((c) => c.id)).toEqual(results.cases.map((c) => c.id));

		for (const response of ['MIN_COST', 'MIN_CHANGE'] as const) {
			const rows = badResults.cases.filter(
				(c) => c.shock === 'AVAILABILITY_SHOCK' && c.response === response
			);
			expect(rows).toHaveLength(3);
			for (const row of rows) {
				expect(row.status).toBe('infeasible');
				expect(row.compliant).toBe(false);
				expect(row.reason && row.reason.length > 0).toBe(true);
				expect(row.amounts).toBeNull();
				expect(row.costEurPerT).toBeNull();
				expect(row.nutrientsOk).toBeNull();
				expect(row.absoluteChangeKgPerT).toBeNull();
				const comp = badResults.compositions.find((c) => c.caseId === row.id)!;
				expect(comp.amounts).toBeNull();
				expect(comp.totalKg).toBeNull();
				expect(
					badResults.checks.some(
						(ch) =>
							ch.caseId === row.id &&
							ch.group === 'solve' &&
							ch.ok === false &&
							ch.detail === row.reason
					)
				).toBe(true);
			}
		}

		for (const row of badResults.cases.filter(
			(c) => c.shock === 'AVAILABILITY_SHOCK' && c.response === 'UNCHANGED'
		)) {
			expect(row.status).toBe('unchanged');
			expect(row.amounts).not.toBeNull();
			expect(row.soyWithinLimit).toBe(false);
			expect(row.compliant).toBe(false);
		}

		const priceRows = badResults.cases.filter((c) => c.shock === 'PRICE_SHOCK');
		expect(priceRows).toHaveLength(9);
		expect(priceRows.every((c) => c.compliant)).toBe(true);
		expect(
			priceRows.every((c) =>
				c.response === 'UNCHANGED' ? c.status === 'unchanged' : c.status === 'optimal'
			)
		).toBe(true);
		expect(
			badResults.cases
				.filter((c) => c.response === 'STARTING')
				.every((c) => c.status === 'optimal' && c.compliant)
		).toBe(true);
	}, 60_000);

	it('keeps the 21 rows and null footprint caps when starting rations are infeasible', async () => {
		const bad = structuredClone(loaded.inputs) as StudyInputs;
		const de = bad.requirements.find((r) => r.Title === 'DEswine')!;
		de.rawValue = 5000; // no feed combination can reach this energy floor
		const badLoaded = buildLoadedStudyInputs(bad, loaded.snapshot);
		const badResults = await runStudy(glpk, badLoaded);

		expect(badResults.cases).toHaveLength(21);
		for (const row of badResults.cases.filter((c) => c.response === 'STARTING')) {
			expect(row.status).toBe('infeasible');
			expect(row.reason && row.reason.length > 0).toBe(true);
			expect(row.amounts).toBeNull();
		}
		for (const row of badResults.cases.filter((c) => c.response !== 'STARTING')) {
			expect(row.status).toBe('infeasible');
			expect(row.amounts).toBeNull();
			expect(row.reason && row.reason.length > 0).toBe(true);
		}
		expect(badResults.sensitivity).toHaveLength(36);
		for (const row of badResults.sensitivity) {
			expect(row.status).toBe('infeasible');
			expect(row.footprintCapKgPerT).toBeNull();
			expect(row.reason && row.reason.length > 0).toBe(true);
		}
	}, 60_000);

	it('derives the price-basis label from the shock multiplier', async () => {
		const changed = structuredClone(loaded.inputs) as StudyInputs;
		changed.shocks.find((s) => s.type === 'price')!.multiplier = 1.3;
		const changedLoaded = buildLoadedStudyInputs(changed, loaded.snapshot);
		const changedResults = await runStudy(glpk, changedLoaded);
		for (const row of changedResults.cases.filter((c) => c.shock === 'PRICE_SHOCK')) {
			expect(row.priceBasis).toBe('soy_plus_30pct');
		}
		for (const row of changedResults.cases.filter((c) => c.shock !== 'PRICE_SHOCK')) {
			expect(row.priceBasis).toBe('base');
		}
	}, 60_000);
});
