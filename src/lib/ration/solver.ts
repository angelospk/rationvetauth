// Least-cost (and least-footprint) ration formulation as a linear program.
// Decision variables x_i = kg of feed i in a batch of `totalWeight` kg.
// Requirements are concentrations in the feed's own unit (g/kg, kcal/kg, ...),
// so a requirement row is  sum(c_i * x_i)  compared with  value * totalWeight.

export interface FeedInput {
	Title?: string;
	price?: number;
	/** kg CO2-eq per kg feed (cradle to farm gate) */
	footprint?: number | null;
	[nutrient: string]: any;
}
export interface Requirement {
	Title: string;
	/** '>' minimum, '<' maximum, '=' exact, '-' range [value, topValue], 'any' none */
	type: string;
	value: number;
	topValue?: number;
}
/** Inclusion limits in % of the mix; applied only when has === true. */
export interface FeedBound {
	Title: string;
	/** index into `feeds`; when set, the bound applies to that feed only (titles can repeat) */
	index?: number;
	has: boolean;
	low?: number;
	high?: number;
}
export interface SolveInput {
	feeds: FeedInput[];
	requirements: Requirement[];
	feedBounds?: FeedBound[];
	/** batch size in kg (default 100) */
	totalWeight?: number;
	/** maximum kg CO2-eq per kg of mix */
	footprintCap?: number;
	objective?: 'cost' | 'footprint';
}
export interface MinimumChangeInput extends Omit<SolveInput, 'objective'> {
	/** Reference mix, in kg, with the same feed order and total weight as `feeds`. */
	referenceAmounts: number[];
	/** Maximum total batch cost in the same currency as `price * amount`. */
	costCap?: number;
}
export interface Check {
	Title: string;
	type: string;
	target: number;
	topValue?: number;
	achieved: number;
	ok: boolean;
}
export type SolveResult =
	| {
			status: 'optimal';
			amounts: number[];
			cost: number;
			costPerKg: number;
			footprint: number | null;
			checks: Check[];
			warnings: string[];
	  }
	| { status: 'infeasible'; reasons: string[] }
	| { status: 'invalid'; reasons: string[] };
export interface ParetoPoint {
	footprint: number;
	cost: number;
	costPerKg: number;
	amounts: number[];
}
export type ParetoResult =
	| { status: 'optimal'; points: ParetoPoint[] }
	| Exclude<SolveResult, { status: 'optimal' }>;

export type MinimumChangeResult =
	| (Extract<SolveResult, { status: 'optimal' }> & {
			/** Sum of absolute ingredient changes, in kg of the batch. */
			absoluteChangeKg: number;
			/** Amount that must be replaced, in kg of the batch. */
			movedKg: number;
	  })
	| Exclude<SolveResult, { status: 'optimal' }>;

const EPS = 1e-6;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const coef = (feed: FeedInput, key: string) => (isNum(feed[key]) ? feed[key] : 0);
const active = (reqs: Requirement[]) => reqs.filter((r) => ['>', '<', '=', '-'].includes(r.type));
const name = (f: FeedInput, i: number) => f.Title || `#${i + 1}`;
const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

export function evaluate(
	feeds: FeedInput[],
	amounts: number[],
	requirements: Requirement[],
	totalWeight: number
): Check[] {
	return active(requirements).map((r) => {
		const achieved = feeds.reduce((s, f, i) => s + coef(f, r.Title) * amounts[i], 0) / totalWeight;
		const lo = r.type === '<' ? -Infinity : r.value;
		const hi = r.type === '>' ? Infinity : r.type === '-' ? (r.topValue ?? Infinity) : r.value;
		const tol = EPS * Math.max(1, Math.abs(r.value));
		const ok = achieved >= lo - tol && achieved <= hi + tol;
		return { Title: r.Title, type: r.type, target: r.value, topValue: r.topValue, achieved, ok };
	});
}

export function mixFootprint(
	feeds: FeedInput[],
	amounts: number[],
	totalWeight: number
): number | null {
	let total = 0;
	for (let i = 0; i < feeds.length; i++) {
		if (amounts[i] <= 1e-9) continue;
		const f = feeds[i].footprint;
		if (!isNum(f)) return null;
		total += f * amounts[i];
	}
	return total / totalWeight;
}

function validate(input: SolveInput, needFootprint: boolean): string[] {
	const reasons: string[] = [];
	if (input.feeds.length === 0) reasons.push('Δεν έχει επιλεγεί καμία τροφή.');
	input.feeds.forEach((f, i) => {
		if (!isNum(f.price) || f.price <= 0) reasons.push(`Λείπει τιμή (€/kg) για: ${name(f, i)}`);
		if (needFootprint && (!isNum(f.footprint) || f.footprint < 0))
			reasons.push(`Λείπει αποτύπωμα (kg CO₂-eq/kg) για: ${name(f, i)}`);
	});
	return reasons;
}

type Row = { name: string; vars: { name: string; coef: number }[]; bnds: any };

/** Rows shared by every LP: batch size, feed bounds, optional footprint cap. */
function baseRows(glpk: any, input: SolveInput, W: number): Row[] {
	const all = input.feeds.map((_, i) => ({ name: `x${i}`, coef: 1 }));
	const rows: Row[] = [{ name: 'total', vars: all, bnds: { type: glpk.GLP_FX, lb: W, ub: W } }];
	(input.feedBounds ?? [])
		.filter((b) => b.has)
		.forEach((b, k) => {
			const vars = input.feeds
				.map((f, i) => ({ f, i }))
				.filter(({ f, i }) => (b.index === undefined ? f.Title === b.Title : i === b.index))
				.map(({ i }) => ({ name: `x${i}`, coef: 1 }));
			if (vars.length === 0) return;
			const lb = ((b.low ?? 0) / 100) * W;
			const ub = ((b.high ?? 100) / 100) * W;
			const type = Math.abs(ub - lb) < 1e-12 ? glpk.GLP_FX : glpk.GLP_DB;
			rows.push({ name: `bound${k}`, vars, bnds: { type, lb, ub } });
		});
	if (isNum(input.footprintCap)) {
		rows.push({
			name: 'footprint',
			vars: input.feeds.map((f, i) => ({ name: `x${i}`, coef: f.footprint as number })),
			bnds: { type: glpk.GLP_UP, lb: 0, ub: input.footprintCap * W }
		});
	}
	return rows;
}

function requirementRow(glpk: any, input: SolveInput, r: Requirement, W: number): Row {
	const vars = input.feeds.map((f, i) => ({ name: `x${i}`, coef: coef(f, r.Title) }));
	const v = r.value * W;
	const top = (r.topValue ?? r.value) * W;
	const bnds =
		r.type === '>'
			? { type: glpk.GLP_LO, lb: v, ub: 0 }
			: r.type === '<'
				? { type: glpk.GLP_UP, lb: 0, ub: v }
				: r.type === '=' || top === v // GLPK rejects a GLP_DB row with equal bounds
					? { type: glpk.GLP_FX, lb: v, ub: v }
					: { type: glpk.GLP_DB, lb: v, ub: top };
	return { name: `req_${r.Title}`, vars, bnds };
}

function costCapRow(glpk: any, input: SolveInput, costCap: number): Row {
	return {
		name: 'cost_cap',
		vars: input.feeds.map((f, i) => ({ name: `x${i}`, coef: f.price as number })),
		bnds: { type: glpk.GLP_UP, lb: 0, ub: costCap }
	};
}

async function runLP(
	glpk: any,
	feeds: FeedInput[],
	objective: (f: FeedInput) => number,
	direction: number,
	rows: Row[]
): Promise<{ ok: boolean; amounts: number[] }> {
	const lp = {
		name: 'ration',
		objective: {
			direction,
			name: 'obj',
			vars: feeds.map((f, i) => ({ name: `x${i}`, coef: objective(f) }))
		},
		subjectTo: rows
	};
	const out = await glpk.solve(lp, { msglev: glpk.GLP_MSG_OFF, presol: true });
	const ok = out?.result?.status === glpk.GLP_OPT;
	const vars = out?.result?.vars ?? {};
	return { ok, amounts: feeds.map((_, i) => Math.max(0, vars[`x${i}`] ?? 0)) };
}

async function runMinimumChangeLP(
	glpk: any,
	feeds: FeedInput[],
	referenceAmounts: number[],
	rows: Row[]
): Promise<{ ok: boolean; amounts: number[] }> {
	const changeRows: Row[] = [];
	for (let i = 0; i < feeds.length; i++) {
		changeRows.push(
			{
				name: `change_up${i}`,
				vars: [
					{ name: `x${i}`, coef: 1 },
					{ name: `change${i}`, coef: -1 }
				],
				bnds: { type: glpk.GLP_UP, lb: 0, ub: referenceAmounts[i] }
			},
			{
				name: `change_down${i}`,
				vars: [
					{ name: `x${i}`, coef: -1 },
					{ name: `change${i}`, coef: -1 }
				],
				bnds: { type: glpk.GLP_UP, lb: 0, ub: -referenceAmounts[i] }
			}
		);
	}
	const lp = {
		name: 'ration_minimum_change',
		objective: {
			direction: glpk.GLP_MIN,
			name: 'absolute_change',
			vars: feeds.flatMap((_, i) => [
				{ name: `x${i}`, coef: 0 },
				{ name: `change${i}`, coef: 1 }
			])
		},
		subjectTo: [...rows, ...changeRows],
		bounds: feeds.flatMap((_, i) => [
			{ name: `x${i}`, type: glpk.GLP_LO, lb: 0, ub: 0 },
			{ name: `change${i}`, type: glpk.GLP_LO, lb: 0, ub: 0 }
		])
	};
	const out = await glpk.solve(lp, { msglev: glpk.GLP_MSG_OFF, presol: true });
	const ok = out?.result?.status === glpk.GLP_OPT;
	const vars = out?.result?.vars ?? {};
	return { ok, amounts: feeds.map((_, i) => Math.max(0, vars[`x${i}`] ?? 0)) };
}

/** Explain an infeasible problem: which single requirement cannot be reached at all. */
async function diagnose(
	glpk: any,
	input: SolveInput,
	W: number,
	extraRows: Row[] = []
): Promise<string[]> {
	const rows = [...baseRows(glpk, input, W), ...extraRows];
	const zero = () => 0;
	const base = await runLP(glpk, input.feeds, zero, glpk.GLP_MIN, rows);
	if (!base.ok) {
		const hasCostCap = extraRows.some((row) => row.name === 'cost_cap');
		if (hasCostCap) {
			const withoutCostCapRows = [
				...baseRows(glpk, input, W),
				...active(input.requirements).map((r) => requirementRow(glpk, input, r, W)),
				...extraRows.filter((row) => row.name !== 'cost_cap')
			];
			const withoutCostCap = await runLP(glpk, input.feeds, zero, glpk.GLP_MIN, withoutCostCapRows);
			if (withoutCostCap.ok)
				return ['Το ανώτατο κόστος είναι πολύ χαμηλό για να τηρηθούν οι απαιτήσεις.'];
		}
		return [
			isNum(input.footprintCap)
				? 'Τα όρια των τροφών ή το μέγιστο αποτύπωμα δεν επιτρέπουν μείγμα με το σωστό σύνολο.'
				: 'Τα όρια % των τροφών δεν επιτρέπουν σύνολο 100% (δες ελάχιστα και μέγιστα).'
		];
	}
	const reasons: string[] = [];
	for (const r of active(input.requirements)) {
		const c = (f: FeedInput) => coef(f, r.Title);
		const conc = (a: number[]) => input.feeds.reduce((s, f, i) => s + c(f) * a[i], 0) / W;
		if (r.type !== '<') {
			const max = await runLP(glpk, input.feeds, c, glpk.GLP_MAX, rows);
			const best = conc(max.amounts);
			if (best < r.value - EPS * Math.max(1, Math.abs(r.value)))
				reasons.push(`${r.Title}: απαιτείται ≥ ${fmt(r.value)}, μέγιστο εφικτό ${fmt(best)}`);
		}
		if (r.type !== '>') {
			const top = r.type === '-' ? (r.topValue ?? r.value) : r.value;
			const min = await runLP(glpk, input.feeds, c, glpk.GLP_MIN, rows);
			const best = conc(min.amounts);
			if (best > top + EPS * Math.max(1, Math.abs(top)))
				reasons.push(`${r.Title}: απαιτείται ≤ ${fmt(top)}, ελάχιστο εφικτό ${fmt(best)}`);
		}
	}
	if (reasons.length === 0)
		reasons.push(
			'Κάθε απαίτηση επιτυγχάνεται χωριστά, αλλά όχι όλες μαζί. Χαλάρωσε μία απαίτηση ή πρόσθεσε τροφή.'
		);
	return reasons;
}

export async function solveRation(glpk: any, input: SolveInput): Promise<SolveResult> {
	const W = input.totalWeight ?? 100;
	const objective = input.objective ?? 'cost';
	const needFootprint = objective === 'footprint' || isNum(input.footprintCap);
	const invalid = validate(input, needFootprint);
	if (!isNum(W) || W <= 0) invalid.push('Το μέγεθος παρτίδας πρέπει να είναι πάνω από 0 kg.');
	if (invalid.length) return { status: 'invalid', reasons: invalid };

	const warnings: string[] = [];
	for (const r of active(input.requirements))
		input.feeds.forEach((f, i) => {
			if (!isNum(f[r.Title]))
				warnings.push(`${name(f, i)}: δεν έχει τιμή για ${r.Title} (μετράει ως 0)`);
		});

	const rows = [
		...baseRows(glpk, input, W),
		...active(input.requirements).map((r) => requirementRow(glpk, input, r, W))
	];
	const price = (f: FeedInput) => f.price as number;
	const fp = (f: FeedInput) => f.footprint as number;
	const [obj, second] = objective === 'footprint' ? [fp, price] : [price, fp];
	const first = await runLP(glpk, input.feeds, obj, glpk.GLP_MIN, rows);
	if (!first.ok) return { status: 'infeasible', reasons: await diagnose(glpk, input, W) };
	let amounts = first.amounts;

	// Lexicographic tie-break: among optimal mixes, take the one that is best on the other
	// criterion (cheapest mix with the least footprint, and vice versa). Needs every footprint.
	if (input.feeds.every((f) => isNum(f.footprint))) {
		const best = input.feeds.reduce((s, f, i) => s + obj(f) * amounts[i], 0);
		const tie: Row = {
			name: 'tie',
			vars: input.feeds.map((f, i) => ({ name: `x${i}`, coef: obj(f) })),
			bnds: { type: glpk.GLP_UP, lb: 0, ub: best + 1e-9 * Math.max(1, Math.abs(best)) }
		};
		const refined = await runLP(glpk, input.feeds, second, glpk.GLP_MIN, [...rows, tie]);
		if (refined.ok) amounts = refined.amounts;
	}

	const cost = input.feeds.reduce((s, f, i) => s + (f.price as number) * amounts[i], 0);
	return {
		status: 'optimal',
		amounts,
		cost,
		costPerKg: cost / W,
		footprint: mixFootprint(input.feeds, amounts, W),
		checks: evaluate(input.feeds, amounts, input.requirements, W),
		warnings
	};
}

/**
 * Re-optimize a ration while changing its composition as little as possible.
 * The distance is the L1 distance from `referenceAmounts`. When the batch size
 * stays fixed, half of that distance is the amount that must be replaced.
 */
export async function solveMinimumChange(
	glpk: any,
	input: MinimumChangeInput
): Promise<MinimumChangeResult> {
	const W = input.totalWeight ?? 100;
	const needFootprint = isNum(input.footprintCap);
	const invalid = validate(input, needFootprint);
	if (!isNum(W) || W <= 0) invalid.push('Το μέγεθος παρτίδας πρέπει να είναι πάνω από 0 kg.');
	if (input.referenceAmounts.length !== input.feeds.length)
		invalid.push('Η αρχική σύνθεση πρέπει να έχει μία ποσότητα για κάθε τροφή.');
	if (input.referenceAmounts.some((amount) => !isNum(amount) || amount < 0))
		invalid.push('Η αρχική σύνθεση δεν μπορεί να έχει αρνητικές ή μη αριθμητικές ποσότητες.');
	const referenceTotal = input.referenceAmounts.reduce((sum, amount) => sum + amount, 0);
	if (isNum(W) && Math.abs(referenceTotal - W) > 1e-6 * Math.max(1, W))
		invalid.push('Η αρχική σύνθεση πρέπει να έχει το ίδιο συνολικό βάρος με την παρτίδα.');
	if (input.costCap !== undefined && (!isNum(input.costCap) || input.costCap < 0))
		invalid.push('Το ανώτατο κόστος πρέπει να είναι μη αρνητικός αριθμός.');
	if (invalid.length) return { status: 'invalid', reasons: invalid };

	const warnings: string[] = [];
	for (const r of active(input.requirements))
		input.feeds.forEach((f, i) => {
			if (!isNum(f[r.Title]))
				warnings.push(`${name(f, i)}: δεν έχει τιμή για ${r.Title} (μετράει ως 0)`);
		});

	const rows = [
		...baseRows(glpk, input, W),
		...active(input.requirements).map((r) => requirementRow(glpk, input, r, W))
	];
	if (isNum(input.costCap)) {
		rows.push(costCapRow(glpk, input, input.costCap));
	}

	const solved = await runMinimumChangeLP(glpk, input.feeds, input.referenceAmounts, rows);
	if (!solved.ok) {
		const extraRows = isNum(input.costCap) ? [costCapRow(glpk, input, input.costCap)] : [];
		return { status: 'infeasible', reasons: await diagnose(glpk, input, W, extraRows) };
	}
	const amounts = solved.amounts;
	const cost = input.feeds.reduce((sum, f, i) => sum + (f.price as number) * amounts[i], 0);
	const absoluteChangeKg = amounts.reduce(
		(sum, amount, i) => sum + Math.abs(amount - input.referenceAmounts[i]),
		0
	);
	return {
		status: 'optimal',
		amounts,
		cost,
		costPerKg: cost / W,
		footprint: mixFootprint(input.feeds, amounts, W),
		checks: evaluate(input.feeds, amounts, input.requirements, W),
		warnings,
		absoluteChangeKg,
		movedKg: absoluteChangeKg / 2
	};
}

/**
 * Cost–footprint trade-off by the epsilon-constraint method:
 * least-cost (F_hi) and least-footprint (F_lo) ends, then `steps` caps in between.
 */
export async function paretoFront(
	glpk: any,
	input: SolveInput,
	steps = 8,
	precomputedCheap?: SolveResult
): Promise<ParetoResult> {
	const base = { ...input, footprintCap: undefined };
	const invalid = validate(base, true);
	if (invalid.length) return { status: 'invalid', reasons: invalid };
	const cheap =
		precomputedCheap && precomputedCheap.status === 'optimal' && isNum(precomputedCheap.footprint)
			? precomputedCheap
			: await solveRation(glpk, { ...base, objective: 'cost' });
	if (cheap.status !== 'optimal') return cheap;
	const green = await solveRation(glpk, { ...base, objective: 'footprint' });
	if (green.status !== 'optimal') return green;
	const point = (r: Extract<SolveResult, { status: 'optimal' }>): ParetoPoint => ({
		footprint: r.footprint as number,
		cost: r.cost,
		costPerKg: r.costPerKg,
		amounts: r.amounts
	});
	const hi = cheap.footprint as number;
	const lo = green.footprint as number;
	if (hi - lo < 1e-9) return { status: 'optimal', points: [point(cheap)] };

	const points: ParetoPoint[] = [point(cheap)];
	for (let k = 1; k <= steps; k++) {
		const cap = k === steps ? lo + 1e-9 : hi - (k * (hi - lo)) / steps;
		const r = await solveRation(glpk, { ...base, objective: 'cost', footprintCap: cap });
		const prev = points[points.length - 1];
		// keep only points that trade a real footprint cut for a real extra cost
		if (r.status === 'optimal' && r.footprint! < prev.footprint - 1e-9 && r.cost > prev.cost + 1e-9)
			points.push(point(r));
	}
	return { status: 'optimal', points };
}
