import { describe, expect, it } from 'vitest';
import { parseSavedRationInput } from './rationInput';

const valid = {
	rationName: 'Βασικό',
	producerName: 'Άγγελος',
	date: '2026-12-27',
	totalWeight: 100,
	tableState: { ratios: false, selfeeds: [{ id: 'feed-1', weight: 100, price: 0.3 }], extraCols: ['CrudeProtein'] }
};

describe('parseSavedRationInput', () => {
	it('keeps the supported ration shape', () => {
		expect(parseSavedRationInput(valid)).toMatchObject(valid);
	});

	it('rejects rows without a feed identity', () => {
		expect(parseSavedRationInput({ ...valid, tableState: { ...valid.tableState, selfeeds: [{ weight: 1 }] } })).toBeNull();
	});

	it('rejects non-finite numeric values', () => {
		expect(parseSavedRationInput({ ...valid, totalWeight: Infinity })).toBeNull();
	});

	it('rejects oversized row lists', () => {
		expect(parseSavedRationInput({ ...valid, tableState: { ...valid.tableState, selfeeds: Array.from({ length: 201 }, () => ({ id: 'x' })) } })).toBeNull();
	});
});
