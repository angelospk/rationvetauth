import { transformObject } from '../greekfuncts';
import type { Requirement } from './solver';

/** Number from a text field; accepts "0,35" and "0.35". Empty or junk -> null. */
export function parseNum(v: unknown): number | null {
	if (typeof v === 'number') return Number.isFinite(v) ? v : null;
	if (typeof v !== 'string') return null;
	const s = v.trim().replace(',', '.');
	if (!/^-?\d+(\.\d+)?$|^-?\.\d+$/.test(s)) return null;
	return Number(s);
}

/** Requirements of one animal template. Keys without a feed column are dropped. */
export function templateRequirements(
	animals: Record<string, any>,
	animal: string,
	category: string,
	stage: string,
	metricTitles: string[]
): { reqs: Requirement[]; ignored: string[] } {
	const raw = animals?.[animal]?.[category]?.[stage];
	if (!raw) return { reqs: [], ignored: [] };
	const all = transformObject(raw).reqs.filter((r) => r.type !== '') as Requirement[];
	return {
		reqs: all.filter((r) => metricTitles.includes(r.Title)),
		ignored: all.filter((r) => !metricTitles.includes(r.Title)).map((r) => r.Title)
	};
}

export interface SavedRow {
	feed: { id?: string; Title?: string; user?: string };
	price: number;
	footprint: number | null;
	amount: number;
}

/** A solved ration in the existing `rations` record shape (kg per feed). */
export function buildSavedState(o: {
	rationName: string;
	producerName: string;
	date: string;
	totalWeight: number;
	rows: SavedRow[];
	requirements: Requirement[];
	costPerKg: number;
	footprint: number | null;
}) {
	return {
		rationName: o.rationName,
		producerName: o.producerName,
		date: o.date,
		totalWeight: o.totalWeight,
		tableState: {
			ratios: false,
			selfeeds: o.rows.map((r) =>
				r.feed.user
					? { id: r.feed.id, weight: r.amount, public: false, mix: false, price: r.price, footprint: r.footprint }
					: { Title: r.feed.Title, weight: r.amount, public: true, price: r.price, footprint: r.footprint }
			),
			extraCols: o.requirements.map((r) => r.Title),
			solver: {
				method: 'glpk-simplex',
				requirements: o.requirements,
				costPerKg: o.costPerKg,
				footprint: o.footprint
			}
		}
	};
}
