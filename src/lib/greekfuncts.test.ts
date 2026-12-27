import { describe, it, expect } from 'vitest';
import { transformObject, reverseTransformObject, formatNumber } from './greekfuncts';

describe('formatNumber', () => {
	it('does not render non-finite table values as NaN', () => {
		expect(formatNumber(Number.NaN)).toBe('');
		expect(formatNumber(Infinity)).toBe('');
	});
});

describe('transformObject', () => {
	it('a plain number in a requirement template is a minimum (">"), not an exact "="', () => {
		const out = transformObject({ CrudeProtein: 210 });
		expect(out.reqs[0]).toMatchObject({ Title: 'CrudeProtein', type: '>', value: 210 });
	});

	it('keeps "<", ">" and ranges', () => {
		const out = transformObject({ CrudeFiber: '<60', Lysine: '>7', DE: '3227-3465' });
		expect(out.reqs).toEqual([
			{ Title: 'CrudeFiber', type: '<', value: 60 },
			{ Title: 'Lysine', type: '>', value: 7 },
			{ Title: 'DE', type: '-', value: 3227, topValue: 3465 }
		]);
	});

	it('reverseTransformObject round-trips a minimum', () => {
		expect(reverseTransformObject(transformObject({ CrudeProtein: 210 }))).toEqual({
			CrudeProtein: '>210'
		});
	});
});
