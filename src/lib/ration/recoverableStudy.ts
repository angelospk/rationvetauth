// 21-case recoverable-ration study runner logic.
// Uses the existing solver only; all study inputs live in one JSON file.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { solveRation, solveMinimumChange, mixFootprint, evaluate } from './solver.ts';
import type {
	FeedInput,
	Requirement,
	FeedBound,
	SolveResult,
	MinimumChangeResult
} from './solver.ts';

const ALLOWED_STATUSES = new Set(['sourced', 'provisional', 'unverified']);
const START_IDS = ['MIN_COST', 'MIN_FOOTPRINT', 'INTERMEDIATE'] as const;
const RESPONSES = ['UNCHANGED', 'MIN_COST', 'MIN_CHANGE'] as const;
const TOL = 1e-6;
const SAME_TOL_KG = 1e-6;

export type StartId = (typeof START_IDS)[number];
export type ResponseId = (typeof RESPONSES)[number];
export type ShockType = 'price' | 'availability';
export type CaseStatus = 'optimal' | 'unchanged' | 'infeasible' | 'invalid';
export type PriceBasis = 'base' | `${string}_plus_${number}pct`;

const SHOCK_FEED_META: Record<string, { slug: string; label: string }> = {
	'Σόγιας - 44': { slug: 'soy', label: 'Soybean meal' },
	'Σιτάρι (μαλακό)': { slug: 'wheat', label: 'Soft wheat' },
	Καλαμπόκι: { slug: 'maize', label: 'Maize' },
	Κριθάρι: { slug: 'barley', label: 'Barley' },
	Ηλίανθου: { slug: 'sunflower', label: 'Sunflower meal' },
	Μπιζέλι: { slug: 'peas', label: 'Peas' }
};

export function shockedIngredientSlug(title: string): string {
	return (
		SHOCK_FEED_META[title]?.slug ??
		(title
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '_')
			.replace(/^_|_$/g, '') ||
			'shocked')
	);
}

export function shockedIngredientLabel(title: string): string {
	return SHOCK_FEED_META[title]?.label ?? title;
}

export interface RequirementInput {
	Title: string;
	display: string;
	type: string;
	rawValue: number;
	rawUnit: string;
	unit: string;
	status: string;
	source_id: string;
	note?: string;
}
export interface SourceInput {
	id: string;
	topic: string;
	citation: string;
	url: string;
	accessed: string;
	observed: string;
	status: string;
}
export interface MineralInput {
	Title: string;
	displayName?: string;
	role?: string;
	price: { value: number; unit: string; status: string; source_id: string; note?: string };
	footprint: {
		value: number;
		unit: string;
		status: string;
		source_id: string;
		ref: string;
		proxy?: boolean;
		note?: string;
	};
	nutrients: Record<string, number | null>;
	nutrients_status: string;
	nutrients_source_id: string;
	nutrients_note?: string;
}
export interface BaseFeedInfo {
	Title: string;
	priceStatus: string;
	priceSourceId: string;
	priceNote: string;
	footprintStatus: string;
	footprintSourceId: string;
	footprintProxy: boolean;
	footprintNote: string;
	nutrientStatus: string;
	nutrientSourceId: string;
	nutrientNote: string;
}
export interface FeedLimitInput {
	Title: string;
	low: number;
	high: number;
	unit: string;
	status: string;
	source_id: string;
	note?: string;
}
export interface ShockInput {
	id: string;
	type: ShockType;
	feed: string;
	multiplier?: number;
	factor?: number;
	rule?: string;
	status: string;
	source_id: string;
	description?: string;
	note?: string;
}
export interface ExcludedFeedInput {
	Title: string;
	status: string;
	source_id: string;
	reason: string;
}
export interface StudyInputs {
	study: string;
	version?: string;
	snapshot: string;
	snapshot_file: string;
	provisional: boolean;
	notice: string;
	batchKg: number;
	animal: {
		class: string;
		weightRangeKg: string;
		source_id: string;
		source: string;
		table: string;
		url: string;
		accessed: string;
		dryMatterBasis: {
			basisPercent: number;
			mixDryMatterGPerKg: number;
			status: string;
			note: string;
		};
	};
	requirements: RequirementInput[];
	excludedFeeds: ExcludedFeedInput[];
	minerals: MineralInput[];
	baseFeedInfo: BaseFeedInfo[];
	feedLimits: FeedLimitInput[];
	shocks: ShockInput[];
	costTolerancePct: { value: number; unit: string; status: string; source_id: string; note?: string };
	sensitivity: {
		footprintCapMultiplier: { value: number; unit: string; status: string; source_id: string };
		costTolerancesPct: number[];
		energyFloors?: number[];
		priceShockMultipliers?: number[];
		availabilityCapsPct?: number[];
		note: string;
	};
	sources: SourceInput[];
}
export interface SnapshotFeed {
	Title: string;
	price: number;
	footprint: number;
	footprint_ref?: string;
	[key: string]: unknown;
}
export interface Snapshot {
	feeds: SnapshotFeed[];
	manifest?: Record<string, unknown>;
}
export interface RequirementMeta extends Requirement {
	rawValue: number;
	rawUnit: string;
	factor: number;
	unit: string;
	display: string;
	status: string;
	source_id: string;
	note?: string;
}
export interface FeedMeta {
	Title: string;
	role: string;
	price: number;
	priceStatus: string;
	priceSource: string;
	priceNote: string;
	footprint: number;
	footprintStatus: string;
	footprintSource: string;
	footprintRef: string;
	footprintProxy: boolean;
	footprintNote: string;
	nutrientStatus: string;
	nutrientSource: string;
	nutrientNote: string;
	limitLow: number;
	limitHigh: number;
	limitStatus: string;
	limitSource: string;
	limitNote: string;
}
export interface LoadedStudyInputs {
	inputs: StudyInputs;
	snapshot: Snapshot;
	feeds: FeedInput[];
	feedMeta: FeedMeta[];
	requirements: Requirement[];
	requirementsMeta: RequirementMeta[];
	excludedFeeds: ExcludedFeedInput[];
}
export interface CaseResult {
	id: string;
	startId: StartId;
	shock: string;
	response: ResponseId | 'STARTING';
	description: string;
	status: CaseStatus;
	compliant: boolean;
	complianceNote: string;
	sameAsStart: boolean | null;
	priceBasis: PriceBasis;
	costEurPerT: number | null;
	costDeltaVsStartEurPerT: number | null;
	costDeltaVsStartPct: number | null;
	minCostRefEurPerT: number | null;
	costLimitEurPerT: number | null;
	costVsMinCostPct: number | null;
	footprintKgPerT: number | null;
	footprintCapKgPerT: number | null;
	footprintOk: boolean | null;
	batchMassKg: number | null;
	shockedKgPerT: number | null;
	shockedSharePct: number | null;
	shockedMaxPct: number | null;
	shockedWithinLimit: boolean | null;
	soyKgPerT: number | null;
	soySharePct: number | null;
	soyMaxPct: number | null;
	soyWithinLimit: boolean | null;
	nutrients: Record<string, number | null>;
	nutrientsOk: boolean | null;
	absoluteChangeKgPerT: number | null;
	movedKgPerT: number | null;
	feedBoundsOk: boolean | null;
	feedBoundsDetail: string;
	costCapOk: boolean | null;
	reason: string | null;
	amounts: number[] | null;
}
export interface CompositionRow {
	caseId: string;
	status: CaseStatus;
	amounts: number[] | null;
	totalKg: number | null;
}
export interface CheckRow {
	caseId: string;
	group: 'nutrient' | 'constraint' | 'solve' | 'study_metric';
	name: string;
	target: number | string | null;
	achieved: number | string | null;
	unit: string | null;
	ok: boolean | null;
	detail: string;
}
export interface PairSummary {
	pairId: string;
	startId: StartId;
	shock: string;
	energyFloor: number | null;
	minCostStatus: CaseStatus;
	minChangeStatus: CaseStatus;
	minCostEurPerT: number | null;
	minChangeEurPerT: number | null;
	extraCostEurPerT: number | null;
	extraCostPct: number | null;
	minCostAbsChangeKgPerT: number | null;
	minCostMovedKgPerT: number | null;
	minChangeAbsChangeKgPerT: number | null;
	minChangeMovedKgPerT: number | null;
	reductionAbsChangeKgPerT: number | null;
	reductionMovedKgPerT: number | null;
	reductionPct: number | null;
	eligible: boolean;
	useful: boolean;
	note: string;
}
export interface SensitivityRow {
	id: string;
	type:
		| 'footprint_cap_plus_5pct'
		| 'cost_tolerance_pct'
		| 'energy_floor'
		| 'price_shock_magnitude'
		| 'availability_cap'
		| 'soy_footprint_proxy'
		| 'key_cap';
	startId: StartId;
	shock: string;
	response: 'MIN_COST' | 'MIN_CHANGE';
	parameterName: string;
	parameterValue: number;
	parameterUnit: string;
	status: CaseStatus;
	compliant: boolean;
	costEurPerT: number | null;
	footprintKgPerT: number | null;
	footprintCapKgPerT: number | null;
	costLimitEurPerT: number | null;
	costVsMinCostPct: number | null;
	absoluteChangeKgPerT: number | null;
	movedKgPerT: number | null;
	shockedKgPerT: number | null;
	soyKgPerT: number | null;
	reason: string | null;
}
export interface StudyResults {
	inputs: StudyInputs;
	snapshot: Snapshot;
	feeds: FeedInput[];
	feedMeta: FeedMeta[];
	requirements: Requirement[];
	requirementsMeta: RequirementMeta[];
	shockedFeed: string;
	shockedFeedSlug: string;
	shockedFeedLabel: string;
	cases: CaseResult[];
	pairs: PairSummary[];
	energyFloorPairs: PairSummary[];
	compositions: CompositionRow[];
	checks: CheckRow[];
	sensitivity: SensitivityRow[];
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const statusOk = (status: string): boolean => ALLOWED_STATUSES.has(status);
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0);

function requireStatus(status: string, what: string): void {
	if (!statusOk(status)) throw new Error(`Invalid status "${status}" for ${what}`);
}

function validateFeed(
	feed: FeedInput,
	requirements: RequirementMeta[],
	role: string
): void {
	const title = feed.Title || '(untitled)';
	if (!finite(feed.price) || feed.price <= 0)
		throw new Error(`Missing or non-positive price for feed ${title}`);
	if (!finite(feed.footprint) || feed.footprint < 0)
		throw new Error(`Missing footprint for feed ${title}`);
	for (const req of requirements) {
		const value = feed[req.Title];
		if (!finite(value))
			throw new Error(`Missing required nutrient ${req.Title} for feed ${title}`);
	}
	if (!role) throw new Error(`Missing role for feed ${title}`);
}

export function buildLoadedStudyInputs(
	inputs: StudyInputs,
	snapshot: Snapshot
): LoadedStudyInputs {
	if (!Array.isArray(inputs.requirements) || inputs.requirements.length === 0)
		throw new Error('Study inputs must define requirements');
	if (!Array.isArray(snapshot?.feeds) || snapshot.feeds.length === 0)
		throw new Error('Snapshot must define feeds');
	if (inputs.batchKg !== 1000)
		throw new Error('Study batchKg must be 1000 kg so batch amounts equal kg per tonne');

	const dm = inputs.animal?.dryMatterBasis;
	if (!dm || !finite(dm.basisPercent) || !finite(dm.mixDryMatterGPerKg))
		throw new Error('Missing dry-matter basis conversion inputs');
	requireStatus(dm.status, 'dryMatterBasis');
	if (dm.basisPercent <= 0 || dm.mixDryMatterGPerKg <= 0)
		throw new Error('Dry-matter basis values must be positive');
	const factor = dm.mixDryMatterGPerKg / (dm.basisPercent * 10);

	const requirementsMeta: RequirementMeta[] = inputs.requirements.map((raw) => {
		requireStatus(raw.status, `requirement ${raw.Title}`);
		if (!finite(raw.rawValue) || !finite(factor))
			throw new Error(`Invalid raw value for requirement ${raw.Title}`);
		return {
			Title: raw.Title,
			type: raw.type,
			value: raw.rawValue * factor,
			rawValue: raw.rawValue,
			rawUnit: raw.rawUnit,
			factor,
			unit: raw.unit,
			display: raw.display,
			status: raw.status,
			source_id: raw.source_id,
			note: raw.note
		};
	});
	const requirements: Requirement[] = requirementsMeta.map(({ Title, type, value }) => ({
		Title,
		type,
		value
	}));

	const limitByTitle = new Map(inputs.feedLimits.map((l) => [l.Title, l] as const));
	const requireLimit = (title: string): FeedLimitInput => {
		const limit = limitByTitle.get(title);
		if (!limit) throw new Error(`Missing inclusion limit for feed ${title}`);
		requireStatus(limit.status, `inclusion limit ${title}`);
		if (
			!finite(limit.low) ||
			!finite(limit.high) ||
			limit.low < 0 ||
			limit.high > 100 ||
			limit.low > limit.high
		)
			throw new Error(`Invalid inclusion limit for feed ${title}`);
		return limit;
	};

	const snapshotByTitle = new Map(snapshot.feeds.map((f) => [f.Title, f] as const));
	const excludedTitles = new Set(inputs.excludedFeeds.map((f) => f.Title));
	const includedTitles = new Set(inputs.baseFeedInfo.map((b) => b.Title));
	for (const feed of snapshot.feeds) {
		if (!includedTitles.has(feed.Title) && !excludedTitles.has(feed.Title))
			throw new Error(
				`Snapshot feed ${feed.Title} is neither in baseFeedInfo nor in excludedFeeds`
			);
	}
	for (const excluded of inputs.excludedFeeds) {
		if (includedTitles.has(excluded.Title))
			throw new Error(`Excluded feed ${excluded.Title} is also included`);
		if (!snapshotByTitle.has(excluded.Title))
			throw new Error(`Excluded feed ${excluded.Title} is not in the snapshot`);
	}

	const feeds: FeedInput[] = [];
	const feedMeta: FeedMeta[] = [];

	for (const info of inputs.baseFeedInfo) {
		const snap = snapshotByTitle.get(info.Title);
		if (!snap) throw new Error(`Base feed ${info.Title} not found in frozen snapshot`);
		requireStatus(info.priceStatus, `price ${info.Title}`);
		requireStatus(info.footprintStatus, `footprint ${info.Title}`);
		requireStatus(info.nutrientStatus, `nutrients ${info.Title}`);
		const feed: FeedInput = { ...snap, Title: info.Title };
		validateFeed(feed, requirementsMeta, 'base feed');
		const limit = requireLimit(info.Title);
		feeds.push(feed);
		feedMeta.push({
			Title: info.Title,
			role: 'base feed',
			price: snap.price,
			priceStatus: info.priceStatus,
			priceSource: info.priceSourceId,
			priceNote: info.priceNote,
			footprint: snap.footprint,
			footprintStatus: info.footprintStatus,
			footprintSource: info.footprintSourceId,
			footprintRef: String(snap.footprint_ref ?? ''),
			footprintProxy: Boolean(info.footprintProxy),
			footprintNote: info.footprintNote,
			nutrientStatus: info.nutrientStatus,
			nutrientSource: info.nutrientSourceId,
			nutrientNote: info.nutrientNote,
			limitLow: limit.low,
			limitHigh: limit.high,
			limitStatus: limit.status,
			limitSource: limit.source_id,
			limitNote: limit.note ?? ''
		});
	}

	for (const mineral of inputs.minerals) {
		if (includedTitles.has(mineral.Title) || feeds.some((f) => f.Title === mineral.Title))
			throw new Error(`Duplicate feed title ${mineral.Title}`);
		requireStatus(mineral.price.status, `price ${mineral.Title}`);
		requireStatus(mineral.footprint.status, `footprint ${mineral.Title}`);
		requireStatus(mineral.nutrients_status, `nutrients ${mineral.Title}`);
		if (!finite(mineral.price.value) || mineral.price.value <= 0)
			throw new Error(`Missing or non-positive price for feed ${mineral.Title}`);
		if (!finite(mineral.footprint.value) || mineral.footprint.value < 0)
			throw new Error(`Missing footprint for feed ${mineral.Title}`);
		const feed: FeedInput = {
			Title: mineral.Title,
			price: mineral.price.value,
			footprint: mineral.footprint.value,
			...mineral.nutrients
		};
		validateFeed(feed, requirementsMeta, mineral.role ?? 'mineral');
		const limit = requireLimit(mineral.Title);
		feeds.push(feed);
		feedMeta.push({
			Title: mineral.Title,
			role: mineral.displayName ?? mineral.role ?? 'mineral supplement',
			price: mineral.price.value,
			priceStatus: mineral.price.status,
			priceSource: mineral.price.source_id,
			priceNote: mineral.price.note ?? '',
			footprint: mineral.footprint.value,
			footprintStatus: mineral.footprint.status,
			footprintSource: mineral.footprint.source_id,
			footprintRef: mineral.footprint.ref,
			footprintProxy: Boolean(mineral.footprint.proxy),
			footprintNote: mineral.footprint.note ?? '',
			nutrientStatus: mineral.nutrients_status,
			nutrientSource: mineral.nutrients_source_id,
			nutrientNote: mineral.nutrients_note ?? '',
			limitLow: limit.low,
			limitHigh: limit.high,
			limitStatus: limit.status,
			limitSource: limit.source_id,
			limitNote: limit.note ?? ''
		});
	}
	if (feeds.length !== inputs.baseFeedInfo.length + inputs.minerals.length)
		throw new Error('Feed count mismatch');
	requireStatus(inputs.costTolerancePct.status, 'costTolerancePct');
	if (!finite(inputs.costTolerancePct.value) || inputs.costTolerancePct.value < 0)
		throw new Error('Invalid costTolerancePct');
	requireStatus(
		inputs.sensitivity.footprintCapMultiplier.status,
		'sensitivity.footprintCapMultiplier'
	);
	if (
		!finite(inputs.sensitivity.footprintCapMultiplier.value) ||
		inputs.sensitivity.footprintCapMultiplier.value <= 0
	)
		throw new Error('Invalid sensitivity footprintCapMultiplier');
	if (
		!Array.isArray(inputs.sensitivity.costTolerancesPct) ||
		inputs.sensitivity.costTolerancesPct.some((v) => !finite(v) || v < 0)
	)
		throw new Error('Invalid sensitivity costTolerancesPct');
	for (const source of inputs.sources) requireStatus(source.status, `source ${source.id}`);

	return {
		inputs,
		snapshot,
		feeds,
		feedMeta,
		requirements,
		requirementsMeta,
		excludedFeeds: inputs.excludedFeeds
	};
}

export async function loadStudyInputs(inputsPath: string): Promise<LoadedStudyInputs> {
	const absInputs = path.resolve(inputsPath);
	const inputs = JSON.parse(await readFile(absInputs, 'utf8')) as StudyInputs;
	const snapshotPath = path.resolve(path.dirname(absInputs), inputs.snapshot_file);
	const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8')) as Snapshot;
	return buildLoadedStudyInputs(inputs, snapshot);
}

interface ScenarioContext {
	shock: ShockInput;
	feeds: FeedInput[];
	bounds: FeedBound[];
	priceBasis: PriceBasis;
	targetMaxPct: number;
	description: string;
}

interface StartState {
	id: StartId;
	result: SolveResult;
	amounts: number[] | null;
	footPerKg: number | null;
	costPerT: number | null;
	capPerKg: number | null;
}

export async function runStudy(glpk: any, loaded: LoadedStudyInputs): Promise<StudyResults> {
	const { inputs, feeds, requirements, requirementsMeta } = loaded;
	const W = inputs.batchKg;
	const perT = 1000 / W;

	const activeTitles: string[] = feeds.map((f, i) => f.Title ?? `#${i + 1}`);
	const indexByTitle = new Map(activeTitles.map((title, i) => [title, i] as const));
	const firstShock = inputs.shocks[0];
	if (!firstShock) throw new Error('Study inputs must define shocks');
	const targetTitle = firstShock.feed;
	for (const shock of inputs.shocks) {
		if (shock.feed !== targetTitle)
			throw new Error('All study shocks must target the same ingredient');
		requireStatus(shock.status, `shock ${shock.id}`);
	}
	const targetIndex = indexByTitle.get(targetTitle);
	if (targetIndex === undefined) throw new Error(`Shock feed ${targetTitle} is not an active feed`);
	const targetSlug = shockedIngredientSlug(targetTitle);
	const targetLabel = shockedIngredientLabel(targetTitle);

	const limitByTitle = new Map(inputs.feedLimits.map((l) => [l.Title, l] as const));
	const baseBounds: FeedBound[] = activeTitles.map((title) => {
		const limit = limitByTitle.get(title);
		if (!limit) throw new Error(`Missing inclusion limit for feed ${title}`);
		return { Title: title, has: true, low: limit.low, high: limit.high };
	});
	const baseTargetMaxPct = limitByTitle.get(targetTitle)!.high;

	const costPerT = (pricedFeeds: FeedInput[], amounts: number[]): number =>
		pricedFeeds.reduce((s, feed, i) => s + (feed.price as number) * amounts[i], 0) * perT;
	const checkBounds = (bounds: FeedBound[], amounts: number[]): { ok: boolean; detail: string } => {
		const violations: string[] = [];
		const boundByTitle = new Map(bounds.filter((b) => b.has).map((b) => [b.Title, b] as const));
		activeTitles.forEach((title, i) => {
			const bound = boundByTitle.get(title);
			if (!bound) return;
			const pct = (amounts[i] / W) * 100;
			const low = bound.low ?? 0;
			const high = bound.high ?? 100;
			const tol = TOL * 100;
			if (pct < low - tol) violations.push(`${title}: ${pct.toFixed(4)}% < ${low}% min`);
			if (pct > high + tol)
				violations.push(`${title}: ${pct.toFixed(4)}% > ${high}% max`);
		});
		return {
			ok: violations.length === 0,
			detail:
				violations.length === 0
					? 'All feeds within their inclusion limits for this scenario.'
					: `Inclusion limit violated: ${violations.join('; ')}`
		};
	};

	const evaluateMix = (args: {
		mixFeeds: FeedInput[];
		amounts: number[];
		bounds: FeedBound[];
		capKgPerT: number | null;
		targetMaxPct: number;
		referenceAmounts?: number[];
	}) => {
		const nutrientChecks = evaluate(args.mixFeeds, args.amounts, requirements, W);
		const nutrients = Object.fromEntries(
			requirements.map((requirement) => [
				requirement.Title,
				args.mixFeeds.reduce(
					(total, feed, i) => total + (finite(feed[requirement.Title]) ? feed[requirement.Title] : 0) * args.amounts[i],
					0
				) / W
			] as const)
		);
		const nutrientsOk = nutrientChecks.every((check) => check.ok);
		const perKg = mixFootprint(args.mixFeeds, args.amounts, W);
		if (perKg === null) throw new Error('Footprint is missing for a used feed');
		const footprintKgPerT = perKg * 1000;
		const footprintOk =
			args.capKgPerT === null ||
			footprintKgPerT <= args.capKgPerT + TOL * Math.max(1, args.capKgPerT);
		const boundsCheck = checkBounds(args.bounds, args.amounts);
		const batchMassKg = sum(args.amounts);
		const massOk = Math.abs(batchMassKg - W) <= TOL * Math.max(1, W);
		const shockedKgPerT = args.amounts[targetIndex];
		const shockedSharePct = (shockedKgPerT / W) * 100;
		const shockedWithinLimit = shockedKgPerT <= (args.targetMaxPct / 100) * W + TOL;
		const referenceAmounts = args.referenceAmounts;
		const absoluteChangeKgPerT = referenceAmounts
			? args.amounts.reduce(
					(total, amount, i) => total + Math.abs(amount - referenceAmounts[i]),
					0
				)
			: 0;
		const sameAsStart = referenceAmounts
			? args.amounts.length === referenceAmounts.length &&
				args.amounts.every(
					(amount, i) => Math.abs(amount - referenceAmounts[i]) <= SAME_TOL_KG
				)
			: null;
		const notes: string[] = [];
		if (!nutrientsOk) notes.push('nutrient requirement not met');
		if (!footprintOk) notes.push('footprint cap exceeded');
		if (!boundsCheck.ok) notes.push(boundsCheck.detail);
		if (!massOk) notes.push('batch mass not 1,000 kg');
		if (!shockedWithinLimit) notes.push(`${targetLabel.toLowerCase()} exceeds ${args.targetMaxPct}% cap`);
		return {
			nutrients,
			nutrientsOk,
			footprintKgPerT,
			footprintOk,
			boundsCheck,
			batchMassKg,
			massOk,
			shockedKgPerT,
			shockedSharePct,
			shockedWithinLimit,
			soyKgPerT: shockedKgPerT,
			soySharePct: shockedSharePct,
			soyWithinLimit: shockedWithinLimit,
			absoluteChangeKgPerT,
			movedKgPerT: absoluteChangeKgPerT / 2,
			sameAsStart,
			notes
		};
	};

	const buildScenario = (shock: ShockInput): ScenarioContext => {
		if (shock.type === 'price') {
			if (!finite(shock.multiplier) || shock.multiplier <= 0)
				throw new Error(`Missing price multiplier for shock ${shock.id}`);
			const pricePct = Math.round((shock.multiplier - 1) * 100);
			const scenarioFeeds = feeds.map((feed, i) =>
				i === targetIndex ? { ...feed, price: (feed.price as number) * shock.multiplier! } : feed
			);
			return {
				shock,
				feeds: scenarioFeeds,
				bounds: baseBounds,
				priceBasis: `${targetSlug}_plus_${pricePct}pct`,
				targetMaxPct: baseTargetMaxPct,
				description: `${targetLabel} price +${pricePct}% (other prices unchanged).`
			};
		}
		if (shock.type === 'availability') {
			if (!finite(shock.factor) || shock.factor < 0 || shock.factor > 1)
				throw new Error(`Missing availability factor for shock ${shock.id}`);
			const effectivePct = baseTargetMaxPct * shock.factor;
			const scenarioBounds = baseBounds.map((b) =>
				b.Title === targetTitle ? { ...b, high: effectivePct } : b
			);
			return {
				shock,
				feeds,
				bounds: scenarioBounds,
				priceBasis: 'base',
				targetMaxPct: effectivePct,
				description: `${targetLabel} maximum inclusion limited to ${effectivePct}% of the mix (${shock.factor * 100}% of baseline ${baseTargetMaxPct}% cap; prices unchanged).`
			};
		}
		throw new Error(`Unknown shock type ${String(shock.type)}`);
	};

	const scenarioDescription = (ctx: ScenarioContext, response: ResponseId | 'STARTING'): string => {
		if (response === 'STARTING') return ctx.description;
		const shockText =
			ctx.shock.type === 'price'
				? `${targetLabel} +${Math.round((ctx.shock.multiplier! - 1) * 100)}% price (shocked price used in all responses; other prices unchanged)`
				: `${targetLabel} availability cap ${ctx.targetMaxPct}% of mix (same cap for all starting rations; prices unchanged)`;
		const responseText =
			response === 'UNCHANGED'
				? 'keep the starting mix unchanged and evaluate it (no re-optimisation)'
				: response === 'MIN_COST'
					? 're-optimise for minimum cost under requirements, inclusion limits and footprint cap at the starting ration footprint'
					: `re-optimise for minimum change of the mix under requirements, inclusion limits, footprint cap at starting footprint and cost <= ${inputs.costTolerancePct.value}% above the min-cost re-optimisation`;
		return `${shockText}; response: ${responseText}.`;
	};

	const baseCaseFields = (args: {
		id: string;
		startId: StartId;
		shock: string;
		response: ResponseId | 'STARTING';
		description: string;
		priceBasis: PriceBasis;
		soyMaxPct: number;
		footprintCapKgPerT: number | null;
	}): Omit<CaseResult, 'status' | 'compliant' | 'complianceNote' | 'reason' | 'amounts'> => ({
		id: args.id,
		startId: args.startId,
		shock: args.shock,
		response: args.response,
		description: args.description,
		sameAsStart: null,
		priceBasis: args.priceBasis,
		costEurPerT: null,
		costDeltaVsStartEurPerT: null,
		costDeltaVsStartPct: null,
		minCostRefEurPerT: null,
		costLimitEurPerT: null,
		costVsMinCostPct: null,
		footprintKgPerT: null,
		footprintCapKgPerT: args.footprintCapKgPerT,
		footprintOk: null,
		batchMassKg: null,
		shockedKgPerT: null,
		shockedSharePct: null,
		shockedMaxPct: args.soyMaxPct,
		shockedWithinLimit: null,
		soyKgPerT: null,
		soySharePct: null,
		soyMaxPct: args.soyMaxPct,
		soyWithinLimit: null,
		nutrients: Object.fromEntries(requirementsMeta.map((r) => [r.Title, null])),
		nutrientsOk: null,
		absoluteChangeKgPerT: null,
		movedKgPerT: null,
		feedBoundsOk: null,
		feedBoundsDetail: '',
		costCapOk: null
	});

	const infeasibleCase = (args: {
		id: string;
		startId: StartId;
		shock: string;
		response: ResponseId | 'STARTING';
		description: string;
		priceBasis: PriceBasis;
		soyMaxPct: number;
		footprintCapKgPerT: number | null;
		status: 'infeasible' | 'invalid';
		reason: string;
	}): CaseResult => ({
		...baseCaseFields(args),
		status: args.status,
		compliant: false,
		complianceNote: args.reason,
		reason: args.reason,
		amounts: null
	});

	const makeStartingCase = (state: StartState, description: string): CaseResult => {
		const capKgPerT = state.capPerKg === null ? null : state.capPerKg * 1000;
		if (state.result.status !== 'optimal') {
			return infeasibleCase({
				id: `START_${state.id}`,
				startId: state.id,
				shock: 'NONE',
				response: 'STARTING',
				description,
				priceBasis: 'base',
				soyMaxPct: baseTargetMaxPct,
				footprintCapKgPerT: capKgPerT,
				status: state.result.status,
				reason: state.result.reasons.join('; ')
			});
		}
		const result = state.result;
		const amounts = result.amounts;
		if (result.warnings.length > 0)
			throw new Error(`Unexpected solver warnings for START_${state.id}: ${result.warnings.join('; ')}`);
		const evalRes = evaluateMix({
			mixFeeds: feeds,
			amounts,
			bounds: baseBounds,
			capKgPerT,
			targetMaxPct: baseTargetMaxPct
		});
		const compliant =
			evalRes.nutrientsOk &&
			evalRes.footprintOk &&
			evalRes.boundsCheck.ok &&
			evalRes.massOk &&
			evalRes.soyWithinLimit;
		return {
			...baseCaseFields({
				id: `START_${state.id}`,
				startId: state.id,
				shock: 'NONE',
				response: 'STARTING',
				description,
				priceBasis: 'base',
				soyMaxPct: baseTargetMaxPct,
				footprintCapKgPerT: capKgPerT
			}),
			status: 'optimal',
			compliant,
			complianceNote: compliant ? 'Compliant.' : evalRes.notes.join('; '),
			sameAsStart: null,
			costEurPerT: result.cost * perT,
			costDeltaVsStartEurPerT: 0,
			costDeltaVsStartPct: 0,
			footprintKgPerT: evalRes.footprintKgPerT,
			footprintOk: evalRes.footprintOk,
			batchMassKg: evalRes.batchMassKg,
			shockedKgPerT: evalRes.shockedKgPerT,
			shockedSharePct: evalRes.shockedSharePct,
			shockedWithinLimit: evalRes.shockedWithinLimit,
			soyKgPerT: evalRes.soyKgPerT,
			soySharePct: evalRes.soySharePct,
			soyWithinLimit: evalRes.soyWithinLimit,
			nutrients: evalRes.nutrients,
			nutrientsOk: evalRes.nutrientsOk,
			absoluteChangeKgPerT: 0,
			movedKgPerT: 0,
			feedBoundsOk: evalRes.boundsCheck.ok,
			feedBoundsDetail: evalRes.boundsCheck.detail,
			costCapOk: null,
			reason: null,
			amounts
		};
	};

	const solveStart = async (
		objective: 'cost' | 'footprint',
		footprintCap?: number
	): Promise<SolveResult> =>
		solveRation(glpk, {
			feeds,
			requirements,
			feedBounds: baseBounds,
			totalWeight: W,
			objective,
			...(footprintCap !== undefined ? { footprintCap } : {})
		});

	const cheap = await solveStart('cost');
	const green = await solveStart('footprint');
	let midCapPerKg: number | null = null;
	let midResult: SolveResult;
	if (
		cheap.status === 'optimal' &&
		green.status === 'optimal' &&
		finite(cheap.footprint) &&
		finite(green.footprint)
	) {
		midCapPerKg = (cheap.footprint + green.footprint) / 2;
		midResult = await solveStart('cost', midCapPerKg);
	} else {
		midResult = {
			status: 'infeasible',
			reasons: [
				'Cannot define intermediate starting ration: minimum-cost or minimum-footprint starting ration is not optimal.'
			]
		};
	}

	const startStates: StartState[] = [
		{
			id: 'MIN_COST',
			result: cheap,
			amounts: cheap.status === 'optimal' ? cheap.amounts : null,
			footPerKg: cheap.status === 'optimal' ? (cheap.footprint as number) : null,
			costPerT: cheap.status === 'optimal' ? cheap.cost * perT : null,
			capPerKg: null
		},
		{
			id: 'MIN_FOOTPRINT',
			result: green,
			amounts: green.status === 'optimal' ? green.amounts : null,
			footPerKg: green.status === 'optimal' ? (green.footprint as number) : null,
			costPerT: green.status === 'optimal' ? green.cost * perT : null,
			capPerKg: null
		},
		{
			id: 'INTERMEDIATE',
			result: midResult,
			amounts: midResult.status === 'optimal' ? midResult.amounts : null,
			footPerKg: midResult.status === 'optimal' ? (midResult.footprint as number) : null,
			costPerT: midResult.status === 'optimal' ? midResult.cost * perT : null,
			capPerKg: midCapPerKg
		}
	];
	const startById = new Map(startStates.map((s) => [s.id, s] as const));
	const midCapKgPerT = midCapPerKg === null ? null : midCapPerKg * 1000;

	const startingCases = START_IDS.map((id) => {
		const state = startById.get(id)!;
		const description =
			id === 'MIN_COST'
				? 'Starting ration: minimum cost (no footprint cap).'
				: id === 'MIN_FOOTPRINT'
					? 'Starting ration: minimum carbon footprint (no cost cap).'
					: `Starting ration: intermediate — minimum cost with footprint cap at midpoint between min-cost and min-footprint footprints (${midCapKgPerT ?? 'n/a'} kg CO2-eq/t).`;
		return makeStartingCase(state, description);
	});
	const cases: CaseResult[] = [...startingCases];
	const scenarioData = new Map<
		string,
		{
			ctx: ScenarioContext;
			start: StartState;
			minCostStatus: CaseStatus;
			minCostReason: string;
			minCostBatchCost: number | null;
			minCostCostPerT: number | null;
		}
	>();

	const buildScenarioRow = (args: {
		id: string;
		start: StartState;
		ctx: ScenarioContext;
		response: 'MIN_COST' | 'MIN_CHANGE';
		result: MinimumChangeResult | SolveResult;
		minCostRow: CaseResult | null;
		costCapBatch: number | null;
	}): CaseResult => {
		const { id, start, ctx, response, result, minCostRow, costCapBatch } = args;
		const capKgPerT = (start.footPerKg as number) * 1000;
		const description = scenarioDescription(ctx, response);
		if (result.status !== 'optimal') {
			return infeasibleCase({
				id,
				startId: start.id,
				shock: ctx.shock.id,
				response,
				description,
				priceBasis: ctx.priceBasis,
				soyMaxPct: ctx.targetMaxPct,
				footprintCapKgPerT: capKgPerT,
				status: result.status,
				reason: result.reasons.join('; ')
			});
		}
		if (result.warnings.length > 0)
			throw new Error(`Unexpected solver warnings for ${id}: ${result.warnings.join('; ')}`);
		const amounts = result.amounts;
		const evalRes = evaluateMix({
			mixFeeds: ctx.feeds,
			amounts,
			bounds: ctx.bounds,
			capKgPerT,
			targetMaxPct: ctx.targetMaxPct,
			referenceAmounts: start.amounts as number[]
		});
		const cost = result.cost * perT;
		const costLimit = costCapBatch === null ? null : costCapBatch * perT;
		const costCapOk =
			costLimit === null || cost <= costLimit + TOL * Math.max(1, Math.abs(costLimit));
		const costDelta = start.costPerT === null ? null : cost - start.costPerT;
		const costDeltaPct =
			start.costPerT !== null && start.costPerT !== 0 ? (costDelta! / start.costPerT) * 100 : null;
		const minCostRef = minCostRow !== null && minCostRow.costEurPerT !== null ? minCostRow.costEurPerT : null;
		const costVsMinCostPct =
			response === 'MIN_COST'
				? 0
				: minCostRef !== null && minCostRef !== 0
					? (cost / minCostRef - 1) * 100
					: null;
		const compliant =
			evalRes.nutrientsOk &&
			evalRes.footprintOk &&
			evalRes.boundsCheck.ok &&
			evalRes.massOk &&
			evalRes.soyWithinLimit &&
			costCapOk;
		const notes = [...evalRes.notes];
		if (!costCapOk) notes.push('cost cap exceeded');
		return {
			...baseCaseFields({
				id,
				startId: start.id,
				shock: ctx.shock.id,
				response,
				description,
				priceBasis: ctx.priceBasis,
				soyMaxPct: ctx.targetMaxPct,
				footprintCapKgPerT: capKgPerT
			}),
			status: 'optimal',
			compliant,
			complianceNote: compliant ? 'Compliant.' : notes.join('; '),
			sameAsStart: evalRes.sameAsStart,
			costEurPerT: cost,
			costDeltaVsStartEurPerT: costDelta,
			costDeltaVsStartPct: costDeltaPct,
			minCostRefEurPerT: minCostRef,
			costLimitEurPerT: costLimit,
			costVsMinCostPct,
			footprintKgPerT: evalRes.footprintKgPerT,
			footprintOk: evalRes.footprintOk,
			batchMassKg: evalRes.batchMassKg,
			shockedKgPerT: evalRes.shockedKgPerT,
			shockedSharePct: evalRes.shockedSharePct,
			shockedWithinLimit: evalRes.shockedWithinLimit,
			soyKgPerT: evalRes.soyKgPerT,
			soySharePct: evalRes.soySharePct,
			soyWithinLimit: evalRes.soyWithinLimit,
			nutrients: evalRes.nutrients,
			nutrientsOk: evalRes.nutrientsOk,
			absoluteChangeKgPerT: evalRes.absoluteChangeKgPerT,
			movedKgPerT: evalRes.movedKgPerT,
			feedBoundsOk: evalRes.boundsCheck.ok,
			feedBoundsDetail: evalRes.boundsCheck.detail,
			costCapOk: costLimit === null ? null : costCapOk,
			reason: null,
			amounts
		};
	};

	const makeUnchangedCase = (
		start: StartState,
		ctx: ScenarioContext,
		minCostRow: CaseResult | null
	): CaseResult => {
		const id = `START_${start.id}__${ctx.shock.id}__UNCHANGED`;
		const capKgPerT = (start.footPerKg as number) * 1000;
		const amounts = start.amounts as number[];
		const description = scenarioDescription(ctx, 'UNCHANGED');
		const evalRes = evaluateMix({
			mixFeeds: ctx.feeds,
			amounts,
			bounds: ctx.bounds,
			capKgPerT,
			targetMaxPct: ctx.targetMaxPct,
			referenceAmounts: amounts
		});
		const cost = costPerT(ctx.feeds, amounts);
		const costDelta = start.costPerT === null ? null : cost - start.costPerT;
		const costDeltaPct =
			start.costPerT !== null && start.costPerT !== 0 ? (costDelta! / start.costPerT) * 100 : null;
		const minCostRef =
			minCostRow !== null && minCostRow.status === 'optimal' ? minCostRow.costEurPerT : null;
		const costVsMinCostPct =
			minCostRef !== null && minCostRef !== 0 ? (cost / minCostRef - 1) * 100 : null;
		const compliant =
			evalRes.nutrientsOk &&
			evalRes.footprintOk &&
			evalRes.boundsCheck.ok &&
			evalRes.massOk &&
			evalRes.soyWithinLimit;
		return {
			...baseCaseFields({
				id,
				startId: start.id,
				shock: ctx.shock.id,
				response: 'UNCHANGED',
				description,
				priceBasis: ctx.priceBasis,
				soyMaxPct: ctx.targetMaxPct,
				footprintCapKgPerT: capKgPerT
			}),
			status: 'unchanged',
			compliant,
			complianceNote: compliant ? 'Compliant.' : evalRes.notes.join('; '),
			sameAsStart: true,
			costEurPerT: cost,
			costDeltaVsStartEurPerT: costDelta,
			costDeltaVsStartPct: costDeltaPct,
			minCostRefEurPerT: minCostRef,
			costVsMinCostPct,
			footprintKgPerT: evalRes.footprintKgPerT,
			footprintOk: evalRes.footprintOk,
			batchMassKg: evalRes.batchMassKg,
			shockedKgPerT: evalRes.shockedKgPerT,
			shockedSharePct: evalRes.shockedSharePct,
			shockedWithinLimit: evalRes.shockedWithinLimit,
			soyKgPerT: evalRes.soyKgPerT,
			soySharePct: evalRes.soySharePct,
			soyWithinLimit: evalRes.soyWithinLimit,
			nutrients: evalRes.nutrients,
			nutrientsOk: evalRes.nutrientsOk,
			absoluteChangeKgPerT: 0,
			movedKgPerT: 0,
			feedBoundsOk: evalRes.boundsCheck.ok,
			feedBoundsDetail: evalRes.boundsCheck.detail,
			costCapOk: null,
			reason: null,
			amounts
		};
	};

	const tolerancePct = inputs.costTolerancePct.value;
	for (const startId of START_IDS) {
		const start = startById.get(startId)!;
		for (const shock of inputs.shocks) {
			const ctx = buildScenario(shock);
			const key = `${startId}__${shock.id}`;
			if (
				start.result.status !== 'optimal' ||
				!start.amounts ||
				start.footPerKg === null ||
				start.costPerT === null
			) {
				const startReason =
					start.result.status === 'optimal'
						? 'starting ration is missing composition'
						: start.result.reasons.join('; ');
				const baseCapKgPerT = start.footPerKg === null ? null : start.footPerKg * 1000;
				const rows: CaseResult[] = RESPONSES.map((response) =>
					infeasibleCase({
						id: `START_${startId}__${shock.id}__${response}`,
						startId,
						shock: shock.id,
						response,
						description: scenarioDescription(ctx, response),
						priceBasis: ctx.priceBasis,
						soyMaxPct: ctx.targetMaxPct,
						footprintCapKgPerT: baseCapKgPerT,
						status: start.result.status === 'invalid' ? 'invalid' : 'infeasible',
						reason: `Starting ration ${startId} is not optimal (${startReason}); scenario cannot be evaluated.`
					})
				);
				cases.push(...rows);
				scenarioData.set(key, {
					ctx,
					start,
					minCostStatus: 'infeasible',
					minCostReason: startReason,
					minCostBatchCost: null,
					minCostCostPerT: null
				});
				continue;
			}

			const minCostRes = await solveRation(glpk, {
				feeds: ctx.feeds,
				requirements,
				feedBounds: ctx.bounds,
				totalWeight: W,
				objective: 'cost',
				footprintCap: start.footPerKg
			});
			const minCostRow = buildScenarioRow({
				id: `START_${startId}__${shock.id}__MIN_COST`,
				start,
				ctx,
				response: 'MIN_COST',
				result: minCostRes,
				minCostRow: null,
				costCapBatch: null
			});
			// self-reference for minCostRef on the MIN_COST row is its own cost
			minCostRow.minCostRefEurPerT = minCostRow.status === 'optimal' ? minCostRow.costEurPerT : null;

			let minChangeRow: CaseResult;
			if (minCostRes.status === 'optimal') {
				const costCapBatch = minCostRes.cost * (1 + tolerancePct / 100);
				const mcRes = await solveMinimumChange(glpk, {
					feeds: ctx.feeds,
					requirements,
					feedBounds: ctx.bounds,
					totalWeight: W,
					footprintCap: start.footPerKg,
					referenceAmounts: start.amounts,
					costCap: costCapBatch
				});
				minChangeRow = buildScenarioRow({
					id: `START_${startId}__${shock.id}__MIN_CHANGE`,
					start,
					ctx,
					response: 'MIN_CHANGE',
					result: mcRes,
					minCostRow,
					costCapBatch
				});
			} else {
				const reason = `Min-cost re-optimisation is ${minCostRes.status} (${minCostRes.reasons.join('; ')}); minimum-change is ${minCostRes.status} too because it uses the same nutrient, footprint-cap and availability constraints plus an additional cost ceiling.`;
				minChangeRow = infeasibleCase({
					id: `START_${startId}__${shock.id}__MIN_CHANGE`,
					startId,
					shock: shock.id,
					response: 'MIN_CHANGE',
					description: scenarioDescription(ctx, 'MIN_CHANGE'),
					priceBasis: ctx.priceBasis,
					soyMaxPct: ctx.targetMaxPct,
					footprintCapKgPerT: start.footPerKg * 1000,
					status: minCostRes.status,
					reason
				});
			}
			const unchangedRow = makeUnchangedCase(start, ctx, minCostRow);
			cases.push(unchangedRow, minCostRow, minChangeRow);
			scenarioData.set(key, {
				ctx,
				start,
				minCostStatus: minCostRow.status,
				minCostReason:
					minCostRes.status === 'optimal' ? '' : minCostRes.reasons.join('; '),
				minCostBatchCost: minCostRes.status === 'optimal' ? minCostRes.cost : null,
				minCostCostPerT: minCostRow.status === 'optimal' ? minCostRow.costEurPerT : null
			});
		}
	}

	if (cases.length !== 21) throw new Error(`Expected 21 cases, got ${cases.length}`);

	// Build checks for every case in sheet order.
	const checks: CheckRow[] = [];
	for (const row of cases) {
		if (!row.amounts) {
			checks.push({
				caseId: row.id,
				group: 'solve',
				name: 'solver_status',
				target: null,
				achieved: row.status,
				unit: null,
				ok: false,
				detail: row.reason ?? row.status
			});
			continue;
		}
		const nutrientChecks = evaluate(feeds, row.amounts, requirements, W);
		const nutrientOkByTitle = new Map(
			requirements.map((requirement) => [
				requirement.Title,
				nutrientChecks.find((check) => check.Title === requirement.Title)?.ok ?? true
			] as const)
		);
		for (const req of requirementsMeta) {
			const achievedValue = row.nutrients[req.Title] as number;
			checks.push({
				caseId: row.id,
				group: 'nutrient',
				name: req.Title,
				target: req.value,
				achieved: achievedValue,
				unit: req.unit,
				ok: req.type === 'any' ? null : nutrientOkByTitle.get(req.Title) ?? false,
				detail:
					req.type === 'any'
						? `${req.display} reported only; not enforced in the main 21.`
						: `${req.display} (${req.type} ${req.value.toFixed(4)} ${req.unit})`
			});
		}
		checks.push({
			caseId: row.id,
			group: 'constraint',
			name: 'footprint_cap',
			target: row.footprintCapKgPerT,
			achieved: row.footprintKgPerT,
			unit: 'kg CO2-eq/t',
			ok: row.footprintOk,
			detail:
				row.footprintCapKgPerT === null
					? 'No footprint cap for this starting ration.'
					: `Cap = ${row.footprintCapKgPerT} kg CO2-eq/t (${row.response === 'STARTING' ? 'midpoint cap' : 'starting ration footprint'}).`
		});
		checks.push({
			caseId: row.id,
			group: 'constraint',
			name: 'batch_mass',
			target: W,
			achieved: row.batchMassKg,
			unit: 'kg',
			ok: row.batchMassKg !== null && Math.abs(row.batchMassKg - W) <= TOL * Math.max(1, W),
			detail: 'Batch must total 1,000 kg.'
		});
		checks.push({
			caseId: row.id,
			group: 'constraint',
			name: `${targetSlug}_limit`,
			target: ((row.shockedMaxPct ?? 0) / 100) * W,
			achieved: row.shockedKgPerT,
			unit: 'kg/t',
			ok: row.shockedWithinLimit,
			detail: `${targetLabel} maximum inclusion ${row.shockedMaxPct}% of the mix.`
		});
		checks.push({
			caseId: row.id,
			group: 'constraint',
			name: 'feed_bounds',
			target: null,
			achieved: null,
			unit: null,
			ok: row.feedBoundsOk,
			detail: row.feedBoundsDetail
		});
		if (row.response === 'MIN_CHANGE' && row.status === 'optimal') {
			checks.push({
				caseId: row.id,
				group: 'constraint',
				name: 'cost_cap',
				target: row.costLimitEurPerT,
				achieved: row.costEurPerT,
				unit: 'EUR/t',
				ok: row.costCapOk,
				detail: `Cost <= min-cost re-optimisation * (1 + ${tolerancePct}%).`
			});
		}
	}
	const summarizePair = (args: {
		pairId: string;
		startId: StartId;
		shock: string;
		energyFloor: number | null;
		minCost?: {
			status: CaseStatus;
			compliant: boolean;
			costEurPerT: number | null;
			absoluteChangeKgPerT: number | null;
			movedKgPerT: number | null;
			reason: string | null;
		};
		minChange?: {
			status: CaseStatus;
			compliant: boolean;
			costEurPerT: number | null;
			absoluteChangeKgPerT: number | null;
			movedKgPerT: number | null;
			reason: string | null;
		};
	}): PairSummary => {
		const { pairId, startId, shock, energyFloor, minCost, minChange } = args;
		const minCostStatus: CaseStatus = minCost?.status ?? 'infeasible';
		const minChangeStatus: CaseStatus = minChange?.status ?? 'infeasible';
		const bothOptimalCompliant = Boolean(
			minCost?.status === 'optimal' &&
				minChange?.status === 'optimal' &&
				minCost.compliant &&
				minChange.compliant &&
				finite(minCost.absoluteChangeKgPerT) &&
				finite(minChange.absoluteChangeKgPerT) &&
				finite(minCost.costEurPerT) &&
				finite(minChange.costEurPerT)
		);
		const minCostAbs = finite(minCost?.absoluteChangeKgPerT) ? minCost!.absoluteChangeKgPerT! : null;
		const minCostMoved = finite(minCost?.movedKgPerT) ? minCost!.movedKgPerT! : null;
		const minChangeAbs = finite(minChange?.absoluteChangeKgPerT)
			? minChange!.absoluteChangeKgPerT!
			: null;
		const minChangeMoved = finite(minChange?.movedKgPerT) ? minChange!.movedKgPerT! : null;
		const reductionAbs =
			bothOptimalCompliant && minCostAbs !== null && minChangeAbs !== null
				? minCostAbs - minChangeAbs
				: null;
		const reductionMoved = reductionAbs !== null ? reductionAbs / 2 : null;
		const reductionPct =
			reductionAbs !== null && minCostAbs !== null && minCostAbs > 1e-3
				? (reductionAbs / minCostAbs) * 100
				: null;
		const extraCostEurPerT =
			bothOptimalCompliant && minCost?.costEurPerT !== null && minChange?.costEurPerT !== null
				? minChange!.costEurPerT! - minCost!.costEurPerT!
				: null;
		const extraCostPct =
			extraCostEurPerT !== null && minCost?.costEurPerT
				? (extraCostEurPerT / minCost.costEurPerT) * 100
				: null;
		const eligible = Boolean(bothOptimalCompliant && minCostAbs !== null && minCostAbs >= 10);
		const useful = Boolean(
			eligible &&
				reductionAbs !== null &&
				reductionPct !== null &&
				reductionAbs >= 10 &&
				reductionPct >= 25
		);
		let note: string;
		if (!bothOptimalCompliant) {
			note =
				minCost?.reason ??
				minChange?.reason ??
				`Infeasible or non-compliant (${minCostStatus} / ${minChangeStatus}).`;
		} else if (!eligible) {
			note =
				minCostAbs !== null && minCostAbs <= 1e-3
					? 'No adjustment needed (min-cost change = 0 kg/t).'
					: `Not eligible: min-cost change ${minCostAbs?.toFixed(3)} kg/t < 10 kg/t.`;
		} else if (useful) {
			note = `Useful: reduction ${reductionAbs!.toFixed(3)} kg/t (${reductionPct!.toFixed(2)}%) >= 10 kg/t and 25%.`;
		} else {
			note = `Eligible, not useful: reduction ${reductionAbs!.toFixed(3)} kg/t (${reductionPct!.toFixed(2)}%) below 10 kg/t or 25%.`;
		}
		return {
			pairId,
			startId,
			shock,
			energyFloor,
			minCostStatus,
			minChangeStatus,
			minCostEurPerT: minCost?.costEurPerT ?? null,
			minChangeEurPerT: minChange?.costEurPerT ?? null,
			extraCostEurPerT,
			extraCostPct,
			minCostAbsChangeKgPerT: minCostAbs,
			minCostMovedKgPerT: minCostMoved,
			minChangeAbsChangeKgPerT: minChangeAbs,
			minChangeMovedKgPerT: minChangeMoved,
			reductionAbsChangeKgPerT: reductionAbs,
			reductionMovedKgPerT: reductionMoved,
			reductionPct,
			eligible,
			useful,
			note
		};
	};

	const pairs: PairSummary[] = [];
	for (const startId of START_IDS) {
		for (const shock of inputs.shocks) {
			const minCost = cases.find(
				(caseRow) =>
					caseRow.startId === startId &&
					caseRow.shock === shock.id &&
					caseRow.response === 'MIN_COST'
			);
			const minChange = cases.find(
				(caseRow) =>
					caseRow.startId === startId &&
					caseRow.shock === shock.id &&
					caseRow.response === 'MIN_CHANGE'
			);
			const pair = summarizePair({
				pairId: `${startId}__${shock.id}`,
				startId,
				shock: shock.id,
				energyFloor: null,
				minCost,
				minChange
			});
			pairs.push(pair);
			checks.push({
				caseId: `PAIR_${startId}__${shock.id}`,
				group: 'study_metric',
				name: 'eligible_pair',
				target: 1,
				achieved: pair.eligible ? 1 : 0,
				unit: 'boolean',
				ok: pair.eligible,
				detail: pair.eligible
					? `Eligible pair: min-cost change ${pair.minCostAbsChangeKgPerT?.toFixed(3)} kg/t >= 10 kg/t.`
					: pair.note
			});
			checks.push({
				caseId: `PAIR_${startId}__${shock.id}`,
				group: 'study_metric',
				name: 'useful_pair',
				target: 1,
				achieved: pair.useful ? 1 : 0,
				unit: 'boolean',
				ok: pair.useful,
				detail: pair.note
			});
		}
	}

	const compositions: CompositionRow[] = cases.map((row) => ({
		caseId: row.id,
		status: row.status,
		amounts: row.amounts ? [...row.amounts] : null,
		totalKg: row.amounts ? sum(row.amounts) : null
	}));

	const sensitivity: SensitivityRow[] = [];
	const fpMultiplier = inputs.sensitivity.footprintCapMultiplier.value;
	const makeSensitivityRow = (args: {
		id: string;
		type: SensitivityRow['type'];
		startId: StartId;
		shock: string;
		response: 'MIN_COST' | 'MIN_CHANGE';
		parameterName: string;
		parameterValue: number;
		parameterUnit: string;
		result: SolveResult | MinimumChangeResult;
		ctx: ScenarioContext;
		start: StartState;
		capPerKg: number | null;
		costCapBatch: number | null;
		refCostPerT: number | null;
	}): SensitivityRow => {
		const {
			id,
			type,
			startId,
			shock,
			response,
			parameterName,
			parameterValue,
			parameterUnit,
			result,
			ctx,
			start,
			capPerKg,
			costCapBatch,
			refCostPerT
		} = args;
		const capKgPerT = capPerKg === null ? null : capPerKg * 1000;
		const costLimit = costCapBatch === null ? null : costCapBatch * perT;
		if (result.status !== 'optimal') {
			return {
				id,
				type,
				startId,
				shock,
				response,
				parameterName,
				parameterValue,
				parameterUnit,
				status: result.status,
				compliant: false,
				costEurPerT: null,
				footprintKgPerT: null,
				footprintCapKgPerT: capKgPerT,
				costLimitEurPerT: costLimit,
				costVsMinCostPct: null,
				absoluteChangeKgPerT: null,
				movedKgPerT: null,
				shockedKgPerT: null,
				soyKgPerT: null,
				reason: result.reasons.join('; ')
			};
		}
		if (result.warnings.length > 0)
			throw new Error(`Unexpected solver warnings for ${id}: ${result.warnings.join('; ')}`);
		const amounts = result.amounts;
		const evalRes = evaluateMix({
			mixFeeds: ctx.feeds,
			amounts,
			bounds: ctx.bounds,
			capKgPerT,
			targetMaxPct: ctx.targetMaxPct,
			referenceAmounts: start.amounts as number[]
		});
		const cost = result.cost * perT;
		const costCapOk =
			costLimit === null || cost <= costLimit + TOL * Math.max(1, Math.abs(costLimit));
		const compliant =
			evalRes.nutrientsOk &&
			evalRes.footprintOk &&
			evalRes.boundsCheck.ok &&
			evalRes.massOk &&
			evalRes.soyWithinLimit &&
			costCapOk;
		const costVsMinCostPct =
			refCostPerT !== null && refCostPerT !== 0 ? (cost / refCostPerT - 1) * 100 : null;
		const notes = [...evalRes.notes];
		if (!costCapOk) notes.push('cost cap exceeded');
		return {
			id,
			type,
			startId,
			shock,
			response,
			parameterName,
			parameterValue,
			parameterUnit,
			status: 'optimal',
			compliant,
			costEurPerT: cost,
			footprintKgPerT: evalRes.footprintKgPerT,
			footprintCapKgPerT: capKgPerT,
			costLimitEurPerT: costLimit,
			costVsMinCostPct,
			absoluteChangeKgPerT: evalRes.absoluteChangeKgPerT,
			movedKgPerT: evalRes.movedKgPerT,
			shockedKgPerT: evalRes.shockedKgPerT,
			soyKgPerT: evalRes.soyKgPerT,
			reason: compliant ? null : notes.join('; ')
		};
	};

	for (const startId of START_IDS) {
		const start = startById.get(startId)!;
		for (const shock of inputs.shocks) {
			const key = `${startId}__${shock.id}`;
			const data = scenarioData.get(key)!;
			const ctx = data.ctx;
			if (start.result.status !== 'optimal' || start.amounts === null || start.footPerKg === null) {
				const reason = 'Starting ration is not optimal; sensitivity run skipped.';
				sensitivity.push(
					makeSensitivityRow({
						id: `SENS_FOOTPRINT_PLUS_5PCT__START_${startId}__${shock.id}__MIN_COST`,
						type: 'footprint_cap_plus_5pct',
						startId,
						shock: shock.id,
						response: 'MIN_COST',
						parameterName: 'footprint_cap_multiplier',
						parameterValue: fpMultiplier,
						parameterUnit: 'x starting footprint',
						result: { status: 'infeasible', reasons: [reason] },
						ctx,
						start,
						capPerKg: null,
						costCapBatch: null,
						refCostPerT: null
					}),
					makeSensitivityRow({
						id: `SENS_FOOTPRINT_PLUS_5PCT__START_${startId}__${shock.id}__MIN_CHANGE`,
						type: 'footprint_cap_plus_5pct',
						startId,
						shock: shock.id,
						response: 'MIN_CHANGE',
						parameterName: 'footprint_cap_multiplier',
						parameterValue: fpMultiplier,
						parameterUnit: 'x starting footprint',
						result: { status: 'infeasible', reasons: [reason] },
						ctx,
						start,
						capPerKg: null,
						costCapBatch: null,
						refCostPerT: null
					})
				);
				for (const tol of inputs.sensitivity.costTolerancesPct) {
					sensitivity.push(
						makeSensitivityRow({
							id: `SENS_COST_TOL_${String(tol).replace('.', '_')}PCT__START_${startId}__${shock.id}__MIN_CHANGE`,
							type: 'cost_tolerance_pct',
							startId,
							shock: shock.id,
							response: 'MIN_CHANGE',
							parameterName: 'cost_tolerance_pct',
							parameterValue: tol,
							parameterUnit: '% above min-cost',
							result: { status: 'infeasible', reasons: [reason] },
							ctx,
							start,
							capPerKg: null,
							costCapBatch: null,
							refCostPerT: null
						})
					);
				}
				continue;
			}
			const startFootPerKg = start.footPerKg;
			const startAmounts = start.amounts;

			const cap5 = startFootPerKg * fpMultiplier;
			const costRes5 = await solveRation(glpk, {
				feeds: ctx.feeds,
				requirements,
				feedBounds: ctx.bounds,
				totalWeight: W,
				objective: 'cost',
				footprintCap: cap5
			});
			sensitivity.push(
				makeSensitivityRow({
					id: `SENS_FOOTPRINT_PLUS_5PCT__START_${startId}__${shock.id}__MIN_COST`,
					type: 'footprint_cap_plus_5pct',
					startId,
					shock: shock.id,
					response: 'MIN_COST',
					parameterName: 'footprint_cap_multiplier',
					parameterValue: fpMultiplier,
					parameterUnit: 'x starting footprint',
					result: costRes5,
					ctx,
					start,
					capPerKg: cap5,
					costCapBatch: null,
					refCostPerT: data.minCostCostPerT
				})
			);
			let mc5Result: SolveResult | MinimumChangeResult;
			let costCap5: number | null = null;
			if (costRes5.status === 'optimal') {
				costCap5 = costRes5.cost * (1 + tolerancePct / 100);
				mc5Result = await solveMinimumChange(glpk, {
					feeds: ctx.feeds,
					requirements,
					feedBounds: ctx.bounds,
					totalWeight: W,
					footprintCap: cap5,
					referenceAmounts: startAmounts,
					costCap: costCap5
				});
			} else {
				const reason = `Min-cost re-optimisation under +${Math.round((fpMultiplier - 1) * 100)}% footprint cap is ${costRes5.status} (${costRes5.reasons.join('; ')}); minimum-change uses the same constraints and is ${costRes5.status} too.`;
				mc5Result = { status: costRes5.status, reasons: [reason] };
			}
			const refCost5 = costRes5.status === 'optimal' ? costRes5.cost * perT : null;
			sensitivity.push(
				makeSensitivityRow({
					id: `SENS_FOOTPRINT_PLUS_5PCT__START_${startId}__${shock.id}__MIN_CHANGE`,
					type: 'footprint_cap_plus_5pct',
					startId,
					shock: shock.id,
					response: 'MIN_CHANGE',
					parameterName: 'footprint_cap_multiplier',
					parameterValue: fpMultiplier,
					parameterUnit: 'x starting footprint',
					result: mc5Result,
					ctx,
					start,
					capPerKg: cap5,
					costCapBatch: costCap5,
					refCostPerT: refCost5
				})
			);

			for (const tol of inputs.sensitivity.costTolerancesPct) {
				let mcResult: SolveResult | MinimumChangeResult;
				let costCap: number | null = null;
				if (data.minCostStatus === 'optimal' && data.minCostBatchCost !== null) {
					costCap = data.minCostBatchCost * (1 + tol / 100);
					mcResult = await solveMinimumChange(glpk, {
						feeds: ctx.feeds,
						requirements,
						feedBounds: ctx.bounds,
						totalWeight: W,
						footprintCap: startFootPerKg,
						referenceAmounts: startAmounts,
						costCap
					});
				} else {
					const failed: SolveResult = {
						status: data.minCostStatus === 'invalid' ? 'invalid' : 'infeasible',
						reasons: [
							`Min-cost re-optimisation is ${data.minCostStatus} (${data.minCostReason}); minimum-change is ${data.minCostStatus} too because it uses the same constraints and no usable cost ceiling exists.`
						]
					};
					mcResult = failed;
				}
				sensitivity.push(
					makeSensitivityRow({
						id: `SENS_COST_TOL_${String(tol).replace('.', '_')}PCT__START_${startId}__${shock.id}__MIN_CHANGE`,
						type: 'cost_tolerance_pct',
						startId,
						shock: shock.id,
						response: 'MIN_CHANGE',
						parameterName: 'cost_tolerance_pct',
						parameterValue: tol,
						parameterUnit: '% above min-cost',
						result: mcResult,
						ctx,
						start,
						capPerKg: startFootPerKg,
						costCapBatch: costCap,
						refCostPerT: data.minCostCostPerT
					})
				);
			}
		}
	}
	const energyFloorPairs: PairSummary[] = [];
	// V2/V3 add pre-declared audit sensitivities for the energy interpretation,
	// shock magnitudes, soybean footprint proxy and key inclusion caps.
	// The original 36 rows remain unchanged and are still the core cap/tolerance sensitivity block.
	if (requirements.some((requirement) => requirement.Title === 'MEswine')) {
		const energyRequirement = requirements.find((requirement) => requirement.Title === 'MEswine')!;
		const floors = inputs.sensitivity.energyFloors ?? [3000, 3100, 3190];
		for (const floor of floors) {
			const energyReqs = requirements.map((requirement) =>
				requirement === energyRequirement ? { ...requirement, type: '>', value: floor } : requirement
			);
			const energyStarts = new Map<StartId, StartState>();
			const energyCost = await solveRation(glpk, {
				feeds,
				requirements: energyReqs,
				feedBounds: baseBounds,
				totalWeight: W,
				objective: 'cost'
			});
			const energyGreen = await solveRation(glpk, {
				feeds,
				requirements: energyReqs,
				feedBounds: baseBounds,
				totalWeight: W,
				objective: 'footprint'
			});
			let energyMid: SolveResult = { status: 'infeasible', reasons: ['Energy sensitivity midpoint unavailable.'] };
			let energyMidCap: number | null = null;
			if (energyCost.status === 'optimal' && energyGreen.status === 'optimal') {
				energyMidCap = ((energyCost.footprint as number) + (energyGreen.footprint as number)) / 2;
				energyMid = await solveRation(glpk, {
					feeds,
					requirements: energyReqs,
					feedBounds: baseBounds,
					totalWeight: W,
					objective: 'cost',
					footprintCap: energyMidCap
				});
			}
			const makeEnergyStart = (id: StartId, result: SolveResult, capPerKg: number | null): StartState => ({
				id,
				result,
				amounts: result.status === 'optimal' ? result.amounts : null,
				footPerKg: result.status === 'optimal' ? (result.footprint as number) : null,
				costPerT: result.status === 'optimal' ? result.cost * perT : null,
				capPerKg
			});
			energyStarts.set('MIN_COST', makeEnergyStart('MIN_COST', energyCost, null));
			energyStarts.set('MIN_FOOTPRINT', makeEnergyStart('MIN_FOOTPRINT', energyGreen, null));
			energyStarts.set('INTERMEDIATE', makeEnergyStart('INTERMEDIATE', energyMid, energyMidCap));
			for (const startId of START_IDS) {
				const start = energyStarts.get(startId)!;
				for (const shock of inputs.shocks) {
					const ctx = scenarioData.get(`${startId}__${shock.id}`)!.ctx;
					let minCostRes: SolveResult;
					if (start.result.status !== 'optimal' || start.footPerKg === null || start.amounts === null) {
						const startReason =
							start.result.status === 'optimal'
								? 'starting ration missing composition'
								: start.result.reasons.join('; ');
						minCostRes = {
							status: start.result.status === 'invalid' ? 'invalid' : 'infeasible',
							reasons: [`Starting ration ${startId} at ME ${floor} is not optimal (${startReason}).`]
						};
					} else {
						minCostRes = await solveRation(glpk, {
							feeds: ctx.feeds,
							requirements: energyReqs,
							feedBounds: ctx.bounds,
							totalWeight: W,
							objective: 'cost',
							footprintCap: start.footPerKg
						});
					}
					const minCostRow = makeSensitivityRow({
						id: `SENS_ENERGY_${floor}__START_${startId}__${shock.id}__MIN_COST`,
						type: 'energy_floor',
						startId,
						shock: shock.id,
						response: 'MIN_COST',
						parameterName: 'ME floor',
						parameterValue: floor,
						parameterUnit: 'kcal/kg as-fed',
						result: minCostRes,
						ctx,
						start,
						capPerKg: start.footPerKg,
						costCapBatch: null,
						refCostPerT: null
					});
					if (minCostRes.status === 'optimal') {
						const achievedEnergy =
							minCostRes.amounts.reduce(
								(total, amount, index) =>
									total + (feeds[index][energyRequirement.Title] as number) * amount,
								0
							) / W;
						if (achievedEnergy < floor - TOL * Math.max(1, floor)) {
							minCostRow.compliant = false;
							minCostRow.reason = `${minCostRow.reason ? `${minCostRow.reason}; ` : ''}ME floor ${floor} not met`;
						}
					}
					minCostRow.reason = minCostRow.reason
						? `${minCostRow.reason}; energy sensitivity floor ${floor}`
						: `energy sensitivity floor ${floor}`;
					sensitivity.push(minCostRow);

					let mcRes: SolveResult | MinimumChangeResult;
					let costCapBatch: number | null = null;
					if (
						minCostRes.status === 'optimal' &&
						start.footPerKg !== null &&
						start.amounts !== null
					) {
						costCapBatch = minCostRes.cost * (1 + tolerancePct / 100);
						mcRes = await solveMinimumChange(glpk, {
							feeds: ctx.feeds,
							requirements: energyReqs,
							feedBounds: ctx.bounds,
							totalWeight: W,
							footprintCap: start.footPerKg,
							referenceAmounts: start.amounts,
							costCap: costCapBatch
						});
					} else {
						const mcReason =
							minCostRes.status === 'optimal'
								? 'starting ration unavailable'
								: `Min-cost at ME ${floor} is ${minCostRes.status} (${minCostRes.reasons.join('; ')})`;
						mcRes = {
							status: minCostRes.status === 'invalid' ? 'invalid' : 'infeasible',
							reasons: [mcReason]
						};
					}
					const minChangeRow = makeSensitivityRow({
						id: `SENS_ENERGY_${floor}__START_${startId}__${shock.id}__MIN_CHANGE`,
						type: 'energy_floor',
						startId,
						shock: shock.id,
						response: 'MIN_CHANGE',
						parameterName: 'ME floor',
						parameterValue: floor,
						parameterUnit: 'kcal/kg as-fed',
						result: mcRes,
						ctx,
						start,
						capPerKg: start.footPerKg,
						costCapBatch,
						refCostPerT: minCostRow.costEurPerT
					});
					if (mcRes.status === 'optimal') {
						const achievedEnergy =
							mcRes.amounts.reduce(
								(total, amount, index) =>
									total + (feeds[index][energyRequirement.Title] as number) * amount,
								0
							) / W;
						if (achievedEnergy < floor - TOL * Math.max(1, floor)) {
							minChangeRow.compliant = false;
							minChangeRow.reason = `${minChangeRow.reason ? `${minChangeRow.reason}; ` : ''}ME floor ${floor} not met`;
						}
					}
					minChangeRow.reason = minChangeRow.reason
						? `${minChangeRow.reason}; energy sensitivity floor ${floor}`
						: `energy sensitivity floor ${floor}`;
					sensitivity.push(minChangeRow);

					energyFloorPairs.push(
						summarizePair({
							pairId: `ME_${floor}__${startId}__${shock.id}`,
							startId,
							shock: shock.id,
							energyFloor: floor,
							minCost: minCostRow,
							minChange: minChangeRow
						})
					);
				}
			}
		}

		for (const mult of inputs.sensitivity.priceShockMultipliers ?? []) {
			const pct = Math.round((mult - 1) * 100);
			const shockId = `PRICE_SHOCK_${pct}PCT`;
			const altFeeds = feeds.map((feed, i) =>
				i === targetIndex ? { ...feed, price: (feed.price as number) * mult } : feed
			);
			const altCtx: ScenarioContext = {
				shock: {
					id: shockId,
					type: 'price',
					feed: targetTitle,
					multiplier: mult,
					status: 'provisional',
					source_id: 'S16'
				},
				feeds: altFeeds,
				bounds: baseBounds,
				priceBasis: `${targetSlug}_plus_${pct}pct`,
				targetMaxPct: baseTargetMaxPct,
				description: `${targetLabel} price +${pct}% sensitivity.`
			};
			for (const startId of START_IDS) {
				const start = startById.get(startId)!;
				if (start.result.status !== 'optimal' || start.footPerKg === null || start.amounts === null)
					continue;
				const minCostRes = await solveRation(glpk, {
					feeds: altFeeds,
					requirements,
					feedBounds: baseBounds,
					totalWeight: W,
					objective: 'cost',
					footprintCap: start.footPerKg
				});
				const minCostRow = makeSensitivityRow({
					id: `SENS_PRICE_${pct}PCT__START_${startId}__MIN_COST`,
					type: 'price_shock_magnitude',
					startId,
					shock: shockId,
					response: 'MIN_COST',
					parameterName: `${targetSlug} price multiplier`,
					parameterValue: mult,
					parameterUnit: 'x base price',
					result: minCostRes,
					ctx: altCtx,
					start,
					capPerKg: start.footPerKg,
					costCapBatch: null,
					refCostPerT: null
				});
				sensitivity.push(minCostRow);
				let mcRes: SolveResult | MinimumChangeResult;
				let costCapBatch: number | null = null;
				if (minCostRes.status === 'optimal') {
					costCapBatch = minCostRes.cost * (1 + tolerancePct / 100);
					mcRes = await solveMinimumChange(glpk, {
						feeds: altFeeds,
						requirements,
						feedBounds: baseBounds,
						totalWeight: W,
						footprintCap: start.footPerKg,
						referenceAmounts: start.amounts,
						costCap: costCapBatch
					});
				} else {
					mcRes = {
						status: minCostRes.status,
						reasons: minCostRes.reasons
					};
				}
				sensitivity.push(
					makeSensitivityRow({
						id: `SENS_PRICE_${pct}PCT__START_${startId}__MIN_CHANGE`,
						type: 'price_shock_magnitude',
						startId,
						shock: shockId,
						response: 'MIN_CHANGE',
						parameterName: `${targetSlug} price multiplier`,
						parameterValue: mult,
						parameterUnit: 'x base price',
						result: mcRes,
						ctx: altCtx,
						start,
						capPerKg: start.footPerKg,
						costCapBatch,
						refCostPerT: minCostRow.costEurPerT
					})
				);
			}
		}

		for (const capPct of inputs.sensitivity.availabilityCapsPct ?? []) {
			const shockId = `AVAILABILITY_CAP_${capPct}PCT`;
			const altBounds = baseBounds.map((b) =>
				b.Title === targetTitle ? { ...b, high: capPct } : b
			);
			const altCtx: ScenarioContext = {
				shock: {
					id: shockId,
					type: 'availability',
					feed: targetTitle,
					factor: capPct / baseTargetMaxPct,
					status: 'provisional',
					source_id: 'S16'
				},
				feeds,
				bounds: altBounds,
				priceBasis: 'base',
				targetMaxPct: capPct,
				description: `${targetLabel} availability cap ${capPct}% sensitivity.`
			};
			for (const startId of START_IDS) {
				const start = startById.get(startId)!;
				if (start.result.status !== 'optimal' || start.footPerKg === null || start.amounts === null)
					continue;
				const minCostRes = await solveRation(glpk, {
					feeds,
					requirements,
					feedBounds: altBounds,
					totalWeight: W,
					objective: 'cost',
					footprintCap: start.footPerKg
				});
				const minCostRow = makeSensitivityRow({
					id: `SENS_AVAIL_${capPct}PCT__START_${startId}__MIN_COST`,
					type: 'availability_cap',
					startId,
					shock: shockId,
					response: 'MIN_COST',
					parameterName: `${targetSlug} availability cap`,
					parameterValue: capPct,
					parameterUnit: '% of mix',
					result: minCostRes,
					ctx: altCtx,
					start,
					capPerKg: start.footPerKg,
					costCapBatch: null,
					refCostPerT: null
				});
				sensitivity.push(minCostRow);
				let mcRes: SolveResult | MinimumChangeResult;
				let costCapBatch: number | null = null;
				if (minCostRes.status === 'optimal') {
					costCapBatch = minCostRes.cost * (1 + tolerancePct / 100);
					mcRes = await solveMinimumChange(glpk, {
						feeds,
						requirements,
						feedBounds: altBounds,
						totalWeight: W,
						footprintCap: start.footPerKg,
						referenceAmounts: start.amounts,
						costCap: costCapBatch
					});
				} else {
					mcRes = {
						status: minCostRes.status,
						reasons: minCostRes.reasons
					};
				}
				sensitivity.push(
					makeSensitivityRow({
						id: `SENS_AVAIL_${capPct}PCT__START_${startId}__MIN_CHANGE`,
						type: 'availability_cap',
						startId,
						shock: shockId,
						response: 'MIN_CHANGE',
						parameterName: `${targetSlug} availability cap`,
						parameterValue: capPct,
						parameterUnit: '% of mix',
						result: mcRes,
						ctx: altCtx,
						start,
						capPerKg: start.footPerKg,
						costCapBatch,
						refCostPerT: minCostRow.costEurPerT
					})
				);
			}
		}

		const soyIndex = indexByTitle.get('Σόγιας - 44');
		if (soyIndex !== undefined) {
			const soyProxyFeeds = feeds.map((feed, index) =>
				index === soyIndex ? { ...feed, footprint: 0.582 } : { ...feed }
			);
			const proxyCost = await solveRation(glpk, { feeds: soyProxyFeeds, requirements, feedBounds: baseBounds, totalWeight: W, objective: 'cost' });
			const proxyGreen = await solveRation(glpk, { feeds: soyProxyFeeds, requirements, feedBounds: baseBounds, totalWeight: W, objective: 'footprint' });
			const proxyMidCap = proxyCost.status === 'optimal' && proxyGreen.status === 'optimal'
				? ((proxyCost.footprint as number) + (proxyGreen.footprint as number)) / 2
				: null;
			for (const startId of START_IDS) {
				const objective = startId === 'MIN_FOOTPRINT' ? 'footprint' : 'cost';
				const result = startId === 'MIN_COST' ? proxyCost : startId === 'MIN_FOOTPRINT' ? proxyGreen :
					proxyMidCap === null ? { status: 'infeasible' as const, reasons: ['Proxy midpoint unavailable.'] } :
					await solveRation(glpk, { feeds: soyProxyFeeds, requirements, feedBounds: baseBounds, totalWeight: W, objective, footprintCap: proxyMidCap });
				const proxyCtx: ScenarioContext = {
					shock: { id: 'SOY_FOOTPRINT_PROXY', type: 'price', feed: 'Σόγιας - 44', multiplier: 1, status: 'provisional', source_id: 'S5' },
					feeds: soyProxyFeeds,
					bounds: baseBounds,
					priceBasis: 'base',
					targetMaxPct: baseTargetMaxPct,
					description: 'Soy footprint proxy without land-use change.'
				};
				const pseudoStart = startById.get(startId)!;
				const row = makeSensitivityRow({
					id: `SENS_SOY_FOOTPRINT_NO_LUC__${startId}`,
					type: 'soy_footprint_proxy',
					startId,
					shock: 'NONE',
					response: 'MIN_COST',
					parameterName: 'soy footprint',
					parameterValue: 0.582,
					parameterUnit: 'kg CO2-eq/kg as-fed',
					result,
					ctx: proxyCtx,
					start: pseudoStart,
					capPerKg: startId === 'INTERMEDIATE' ? proxyMidCap : null,
					costCapBatch: null,
					refCostPerT: null
				});
				row.reason = row.reason ? `${row.reason}; soy footprint proxy without land-use change` : 'soy footprint proxy without land-use change';
				sensitivity.push(row);
			}
		}

		for (const [title, caps] of [
			['Μπιζέλι', [10, 20, 40]],
			['Ηλίανθου', [0, 15, 30]],
			['Ανθρακικό ασβέστιο', [1, 5]],
			['Αλάτι', [1, 5]]
		] as const) {
			const feedIndex = activeTitles.indexOf(title);
			if (feedIndex < 0) continue;
			for (const cap of caps) {
				const capBounds = baseBounds.map((bound, index) => index === feedIndex ? { ...bound, high: cap } : bound);
				const result = await solveRation(glpk, {
					feeds,
					requirements,
					feedBounds: capBounds,
					totalWeight: W,
					objective: 'cost'
				});
				const auditCtx: ScenarioContext = {
					shock: { id: 'KEY_CAP', type: 'availability', feed: title, factor: cap / (limitByTitle.get(title)?.high ?? 100), status: 'provisional', source_id: 'S10' },
					feeds,
					bounds: capBounds,
					priceBasis: 'base',
					targetMaxPct: title === targetTitle ? cap : baseTargetMaxPct,
					description: `Key cap sensitivity for ${title}.`
				};
				const auditStartIds: StartId[] = title === 'Αλάτι' ? ['MIN_COST', 'MIN_FOOTPRINT'] : ['MIN_COST'];
				for (const auditStartId of auditStartIds) {
				const row = makeSensitivityRow({
					id: `SENS_CAP__${title}__${cap}__${auditStartId}`,
					type: 'key_cap',
					startId: auditStartId,
					shock: 'NONE',
					response: 'MIN_COST',
					parameterName: `${title} cap`,
					parameterValue: cap,
					parameterUnit: '% of mix',
					result,
					ctx: auditCtx,
					start: startById.get(auditStartId)!,
					capPerKg: null,
					costCapBatch: null,
					refCostPerT: null
				});
				row.reason = row.reason ? `${row.reason}; key cap sensitivity ${title}=${cap}%` : `key cap sensitivity ${title}=${cap}%`;
				sensitivity.push(row);
				}
			}
		}
	}
	if (sensitivity.length < 36)
		throw new Error(`Expected at least 36 sensitivity rows, got ${sensitivity.length}`);

	return {
		inputs,
		snapshot: loaded.snapshot,
		feeds,
		feedMeta: loaded.feedMeta,
		requirements,
		requirementsMeta,
		shockedFeed: targetTitle,
		shockedFeedSlug: targetSlug,
		shockedFeedLabel: targetLabel,
		cases,
		pairs,
		energyFloorPairs,
		compositions,
		checks,
		sensitivity
	};
}
