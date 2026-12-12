import { describe, it, expect } from 'vitest';
import { parseNum, templateRequirements, buildSavedState } from './workspace';

describe('parseNum', () => {
	it('accepts a Greek decimal comma and a dot', () => {
		expect(parseNum('0,35')).toBe(0.35);
		expect(parseNum('0.35')).toBe(0.35);
		expect(parseNum(' 12 ')).toBe(12);
	});
	it('empty or junk is null, never 0', () => {
		expect(parseNum('')).toBeNull();
		expect(parseNum('abc')).toBeNull();
		expect(parseNum(undefined)).toBeNull();
		expect(parseNum('1,2,3')).toBeNull();
	});
	it('passes numbers through', () => {
		expect(parseNum(3)).toBe(3);
		expect(parseNum(NaN)).toBeNull();
	});
});

describe('templateRequirements', () => {
	const animals = {
		swine: {
			Χοίροι: {
				'5 ως 10': { DE: 3107, CrudeFiber: '<50', 'ΚΤ': '<1200', Lysine: 11 }
			}
		}
	};
	const metrics = ['DE', 'CrudeFiber', 'Lysine'];

	it('turns a template into requirements; plain numbers are minimums', () => {
		const { reqs } = templateRequirements(animals, 'swine', 'Χοίροι', '5 ως 10', metrics);
		expect(reqs).toEqual([
			{ Title: 'DE', type: '>', value: 3107 },
			{ Title: 'CrudeFiber', type: '<', value: 50 },
			{ Title: 'Lysine', type: '>', value: 11 }
		]);
	});

	it('drops keys that no feed column has, and names them', () => {
		const { ignored } = templateRequirements(animals, 'swine', 'Χοίροι', '5 ως 10', metrics);
		expect(ignored).toEqual(['ΚΤ']);
	});

	it('unknown selection gives nothing', () => {
		expect(templateRequirements(animals, 'swine', 'x', 'y', metrics).reqs).toEqual([]);
	});
});

describe('buildSavedState', () => {
	it('stores kg per feed (ratios off), prices and the result, in the old State shape', () => {
		const s = buildSavedState({
			rationName: 'Ορνίθια',
			producerName: 'Α',
			date: '2026-12-12',
			totalWeight: 200,
			rows: [
				{ feed: { Title: 'Καλαμπόκι' }, price: 0.3, footprint: 0.443, amount: 150 },
				{ feed: { id: 'u1', Title: 'Δική μου', user: 'me' }, price: 0.5, footprint: null, amount: 50 }
			],
			requirements: [{ Title: 'CrudeProtein', type: '>', value: 210 }],
			costPerKg: 0.35,
			footprint: null
		});
		expect(s.totalWeight).toBe(200);
		expect(s.tableState.ratios).toBe(false);
		expect(s.tableState.selfeeds).toEqual([
			{ Title: 'Καλαμπόκι', weight: 150, public: true, price: 0.3, footprint: 0.443 },
			{ id: 'u1', weight: 50, public: false, mix: false, price: 0.5, footprint: null }
		]);
		expect(s.tableState.extraCols).toEqual(['CrudeProtein']);
		expect(s.tableState.solver).toMatchObject({
			method: 'glpk-simplex',
			costPerKg: 0.35,
			requirements: [{ Title: 'CrudeProtein', type: '>', value: 210 }]
		});
	});
});
