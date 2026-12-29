import { describe, it, expect, beforeAll } from 'vitest';
// Node build of the bundled GLPK (the browser build needs a Worker).
import glpkFactory from '../glpk.js/dist/glpk.js';
import {
	solveRation,
	solveMinimumChange,
	paretoFront,
	evaluate,
	mixFootprint,
	type FeedInput,
	type Requirement
} from './solver';

let glpk: any;
beforeAll(async () => {
	glpk = await (glpkFactory as unknown as () => Promise<any>)();
});

// Two synthetic feeds: protein in g/kg, price in €/kg, footprint in kg CO2-eq/kg.
const A = (): FeedInput => ({ Title: 'A', CrudeProtein: 100, price: 0.4, footprint: 0.3 });
const B = (): FeedInput => ({ Title: 'B', CrudeProtein: 300, price: 0.2, footprint: 0.9 });
const cp = (type: string, value: number, topValue?: number): Requirement => ({
	Title: 'CrudeProtein',
	type,
	value,
	topValue
});
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 4);

describe('solveRation: requirement types', () => {
	it('"=" is an exact value, not a minimum (75 kg A + 25 kg B, 35 €)', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('=', 150)] });
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 75);
		close(r.amounts[1], 25);
		close(r.cost, 35);
	});

	it('">" is a minimum: the cheap high-protein feed alone (0/100 kg, 20 €)', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('>', 150)] });
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 0);
		close(r.amounts[1], 100);
		close(r.cost, 20);
	});

	it('"<" is a maximum', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('<', 200)] });
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		// cheapest with CP <= 200 g/kg: 50 kg A + 50 kg B = 30 €
		close(r.amounts[0], 50);
		close(r.cost, 30);
	});

	it('"-" is a range [value, topValue]', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('-', 150, 250)] });
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		// cheapest inside 150..250: as much B as allowed -> CP 250 -> 25 kg A, 75 kg B = 25 €
		close(r.amounts[0], 25);
		close(r.cost, 25);
	});

	it('"any" adds no constraint', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('any', 999)] });
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[1], 100);
	});
});

describe('solveRation: batch size', () => {
	it('total amount equals totalWeight (50 kg)', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			totalWeight: 50
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0] + r.amounts[1], 50);
		close(r.cost, 10);
	});

	it('requirements are concentrations: 250 kg with CP = 150 -> 187.5 / 62.5 kg', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('=', 150)],
			totalWeight: 250
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 187.5);
		close(r.amounts[1], 62.5);
		close(r.cost, 87.5);
	});
});

describe('solveRation: feed bounds (% of the mix)', () => {
	it('a maximum of 0 % forbids the feed (it is not read as 100)', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			feedBounds: [{ Title: 'B', has: true, low: 0, high: 0 }]
		});
		expect(r.status).toBe('infeasible');
		if (r.status !== 'infeasible') return;
		expect(r.reasons.join(' ')).toContain('CrudeProtein');
	});

	it('a missing maximum means 100 %', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			feedBounds: [{ Title: 'A', has: true, low: 10 }]
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 10);
		close(r.cost, 22);
	});

	it('bounds scale with the batch size (20 % of 50 kg = 10 kg)', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			feedBounds: [{ Title: 'A', has: true, low: 20, high: 100 }],
			totalWeight: 50
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 10);
	});

	it('bounds with has=false are ignored', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			feedBounds: [{ Title: 'B', has: false, low: 0, high: 0 }]
		});
		expect(r.status).toBe('optimal');
	});
});

describe('solveRation: infeasible and invalid input', () => {
	it('infeasible names the requirement that no feed can reach', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('>', 400)] });
		expect(r.status).toBe('infeasible');
		if (r.status !== 'infeasible') return;
		expect(r.reasons.length).toBeGreaterThan(0);
		expect(r.reasons.join(' ')).toContain('CrudeProtein');
		expect((r as any).amounts).toBeUndefined();
	});

	it('a feed without a price (0, missing or negative) is invalid input, never a free feed', async () => {
		for (const price of [0, undefined, -1, NaN]) {
			const r = await solveRation(glpk, {
				feeds: [A(), { ...B(), price }],
				requirements: [cp('>', 150)]
			});
			expect(r.status).toBe('invalid');
			if (r.status !== 'invalid') return;
			expect(r.reasons.join(' ')).toContain('B');
		}
	});

	it('no feeds is invalid', async () => {
		const r = await solveRation(glpk, { feeds: [], requirements: [cp('>', 150)] });
		expect(r.status).toBe('invalid');
	});

	it('a missing nutrient value counts as 0 and is reported as a warning', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150), { Title: 'Lysine', type: '>', value: 0 }]
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		expect(r.warnings.join(' ')).toContain('Lysine');
	});

	it('does not mutate the input feeds', async () => {
		const feeds = [A(), B()];
		const before = JSON.stringify(feeds);
		await solveRation(glpk, { feeds, requirements: [cp('=', 150)] });
		expect(JSON.stringify(feeds)).toBe(before);
	});
});

describe('solveRation: checks (independent evaluation)', () => {
	it('returns achieved value per requirement and ok flags', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('=', 150)] });
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		expect(r.checks).toHaveLength(1);
		close(r.checks[0].achieved, 150);
		expect(r.checks[0].ok).toBe(true);
	});

	it('evaluate flags a mix that misses a target', () => {
		const checks = evaluate([A(), B()], [100, 0], [cp('>', 150)], 100);
		close(checks[0].achieved, 100);
		expect(checks[0].ok).toBe(false);
	});
});

describe('footprint (kg CO2-eq per kg mix)', () => {
	it('mixFootprint is the weighted mean, null if a used feed has no value', () => {
		close(mixFootprint([A(), B()], [50, 50], 100) as number, 0.6);
		expect(mixFootprint([A(), { ...B(), footprint: null }], [50, 50], 100)).toBeNull();
		// an unused feed without a value does not matter
		close(mixFootprint([A(), { ...B(), footprint: null }], [100, 0], 100) as number, 0.3);
	});

	it('optimal result reports the mix footprint', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('>', 150)] });
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.footprint as number, 0.9);
	});

	it('footprintCap limits the footprint per kg of mix (cap 0.6 -> 50/50, 30 €)', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			footprintCap: 0.6
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[1], 50);
		close(r.cost, 30);
		close(r.footprint as number, 0.6);
	});

	it('objective "footprint" minimises CO2-eq (25 kg B, 0.45 kg CO2-eq/kg)', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			objective: 'footprint'
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[1], 25);
		close(r.footprint as number, 0.45);
		close(r.cost, 35);
	});

	it('a cap below the reachable minimum is infeasible', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			footprintCap: 0.4
		});
		expect(r.status).toBe('infeasible');
	});

	it('cap or footprint objective with a feed that has no footprint is invalid', async () => {
		const r = await solveRation(glpk, {
			feeds: [A(), { ...B(), footprint: undefined }],
			requirements: [cp('>', 150)],
			footprintCap: 0.6
		});
		expect(r.status).toBe('invalid');
		if (r.status !== 'invalid') return;
		expect(r.reasons.join(' ')).toContain('B');
	});
});

describe('paretoFront (epsilon-constraint)', () => {
	it('goes from least-cost to least-footprint with steps+1 points', async () => {
		const res = await paretoFront(glpk, { feeds: [A(), B()], requirements: [cp('>', 150)] }, 4);
		expect(res.status).toBe('optimal');
		if (res.status !== 'optimal') return;
		const pts = res.points;
		expect(pts).toHaveLength(5);
		close(pts[0].cost, 20);
		close(pts[0].footprint, 0.9);
		close(pts[4].cost, 35);
		close(pts[4].footprint, 0.45);
		for (let i = 1; i < pts.length; i++) {
			expect(pts[i].footprint).toBeLessThanOrEqual(pts[i - 1].footprint + 1e-9);
			expect(pts[i].cost).toBeGreaterThanOrEqual(pts[i - 1].cost - 1e-9);
		}
		// every point carries its mix
		expect(pts[2].amounts).toHaveLength(2);
	});

	it('cost is per kg of mix and independent of the batch size', async () => {
		const res = await paretoFront(
			glpk,
			{ feeds: [A(), B()], requirements: [cp('>', 150)], totalWeight: 250 },
			2
		);
		expect(res.status).toBe('optimal');
		if (res.status !== 'optimal') return;
		close(res.points[0].costPerKg, 0.2);
		close(res.points[0].cost, 50);
	});

	it('returns the solver status when the base problem is infeasible', async () => {
		const res = await paretoFront(glpk, { feeds: [A(), B()], requirements: [cp('>', 400)] }, 4);
		expect(res.status).toBe('infeasible');
	});

	it('a single point when cost and footprint do not conflict', async () => {
		const C = { Title: 'C', CrudeProtein: 300, price: 0.2, footprint: 0.2 };
		const res = await paretoFront(glpk, { feeds: [A(), C], requirements: [cp('>', 150)] }, 4);
		expect(res.status).toBe('optimal');
		if (res.status !== 'optimal') return;
		expect(res.points).toHaveLength(1);
	});

	it('reuses precomputedCheap and produces identical results to uncached paretoFront', async () => {
		const input = { feeds: [A(), B()], requirements: [cp('>', 150)] };
		const cheap = await solveRation(glpk, { ...input, objective: 'cost' });
		expect(cheap.status).toBe('optimal');
		const uncached = await paretoFront(glpk, input, 4);
		const cached = await paretoFront(glpk, input, 4, cheap);
		expect(cached).toEqual(uncached);
	});
});

describe('solveMinimumChange', () => {
	it('keeps the reference mix when it satisfies the scenario cost cap', async () => {
		const referenceAmounts = [50, 50];
		const r = await solveMinimumChange(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			referenceAmounts,
			totalWeight: 100,
			costCap: 30
		});
		expect(referenceAmounts).toEqual([50, 50]);
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 50);
		close(r.amounts[1], 50);
		close(r.absoluteChangeKg, 0);
		close(r.movedKg, 0);
	});

	it('minimizes absolute composition change under nutrition and cost limits', async () => {
		const r = await solveMinimumChange(glpk, {
			feeds: [
				{ ...A(), price: 0.2 },
				{ ...B(), price: 0.4 }
			],
			requirements: [cp('>', 150)],
			referenceAmounts: [0, 100],
			totalWeight: 100,
			costCap: 25
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 75);
		close(r.amounts[1], 25);
		close(r.absoluteChangeKg, 150);
		close(r.movedKg, 75);
	});

	it('rejects a reference mix with the wrong total weight', async () => {
		const r = await solveMinimumChange(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			referenceAmounts: [40, 40],
			totalWeight: 100
		});
		expect(r.status).toBe('invalid');
		if (r.status !== 'invalid') return;
		expect(r.reasons.join(' ')).toContain('ίδιο συνολικό βάρος');
	});

	it('explains when the cost cap causes infeasibility', async () => {
		const r = await solveMinimumChange(glpk, {
			feeds: [A(), B()],
			requirements: [cp('>', 150)],
			referenceAmounts: [50, 50],
			totalWeight: 100,
			costCap: 15
		});
		expect(r.status).toBe('infeasible');
		if (r.status !== 'infeasible') return;
		expect(r.reasons.join(' ')).toContain('ανώτατο κόστος');
	});
});

describe('review round 1 regressions', () => {
	it('a range with equal ends (150..150) is exact, not infeasible', async () => {
		const r = await solveRation(glpk, { feeds: [A(), B()], requirements: [cp('-', 150, 150)] });
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 75);
	});

	it('a bound with an index applies to that feed only, not to every feed with the same Title', async () => {
		const pub = A();
		const own = { ...B(), Title: 'A' }; // a private feed named like a public one
		const r = await solveRation(glpk, {
			feeds: [pub, own],
			requirements: [cp('>', 150)],
			feedBounds: [{ Title: 'A', index: 0, has: true, high: 0 }]
		});
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		close(r.amounts[0], 0);
		close(r.amounts[1], 100);
	});

	it('equal-price feeds: cost ties are broken by footprint, and the front has no dominated points', async () => {
		const hi = { Title: 'H', CrudeProtein: 300, price: 0.2, footprint: 0.9 };
		const lo = { Title: 'L', CrudeProtein: 300, price: 0.2, footprint: 0.3 };
		for (const feeds of [
			[hi, lo],
			[lo, hi]
		]) {
			const r = await solveRation(glpk, { feeds, requirements: [cp('>', 150)] });
			expect(r.status).toBe('optimal');
			if (r.status !== 'optimal') return;
			close(r.footprint as number, 0.3);
		}
		for (const feeds of [
			[A(), hi, lo],
			[A(), lo, hi],
			[hi, A(), lo]
		]) {
			const res = await paretoFront(glpk, { feeds, requirements: [cp('>', 150)] }, 4);
			expect(res.status).toBe('optimal');
			if (res.status !== 'optimal') return;
			const pts = res.points;
			close(pts[0].footprint, 0.3); // the cheapest end is already the greener equal-cost mix
			for (let i = 1; i < pts.length; i++) {
				expect(pts[i].footprint).toBeLessThan(pts[i - 1].footprint);
				expect(pts[i].cost).toBeGreaterThan(pts[i - 1].cost);
			}
		}
	});
});

describe('solveRation: boundary contracts', () => {
	it('rejects a non-positive or non-finite batch size before calling GLPK', async () => {
		for (const totalWeight of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
			const r = await solveRation(glpk, {
				feeds: [A(), B()],
				requirements: [cp('>', 150)],
				totalWeight
			});
			expect(r.status).toBe('invalid');
			if (r.status === 'invalid') expect(r.reasons.join(' ')).toContain('μέγεθος παρτίδας');
		}
	});

	it('uses an indexed feed bound when feed titles are duplicated', async () => {
		const feeds = [
			{ ...A(), Title: 'ίδιο' },
			{ ...B(), Title: 'ίδιο' }
		];
		const r = await solveRation(glpk, {
			feeds,
			requirements: [cp('>', 150)],
			feedBounds: [{ Title: 'ίδιο', index: 1, has: true, low: 0, high: 0 }]
		});
		expect(r.status).toBe('infeasible');
	});

	it('returns one Pareto point when cost and footprint objectives are identical', async () => {
		const feeds = [
			{ Title: 'A', CrudeProtein: 100, price: 0.4, footprint: 0.4 },
			{ Title: 'B', CrudeProtein: 300, price: 0.2, footprint: 0.2 }
		];
		const r = await paretoFront(glpk, { feeds, requirements: [cp('>', 150)] }, 4);
		expect(r.status).toBe('optimal');
		if (r.status !== 'optimal') return;
		expect(r.points).toHaveLength(1);
		expect(r.points[0].footprint).toBeCloseTo(r.points[0].costPerKg, 6);
	});
});
