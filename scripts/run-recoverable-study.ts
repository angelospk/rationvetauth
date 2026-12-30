#!/usr/bin/env node
/**
 * Write the PROVISIONAL 21-case recoverable-ration workbook.
 *
 * Usage
 *   node scripts/run-recoverable-study.ts
 *   node scripts/run-recoverable-study.ts --inputs data/recoverable-study/2026-10-provisional/inputs.json \
 *     --out data/recoverable-study/2026-10-provisional/recoverable-study-21-cases-PROVISIONAL.xlsx
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from '@e965/xlsx';
import glpkFactory from '../src/lib/glpk.js/dist/glpk.js';
import { loadStudyInputs, runStudy } from '../src/lib/ration/recoverableStudy.ts';
import type {
	CaseResult,
	CheckRow,
	CompositionRow,
	LoadedStudyInputs,
	PairSummary,
	SensitivityRow,
	StudyResults
} from '../src/lib/ration/recoverableStudy.ts';

function studyBanner(inputs: LoadedStudyInputs['inputs']): string {
	const ver = inputs.version ? ` ${inputs.version}` : '';
	return `PROVISIONAL — NOT FOR PUBLICATION — ${inputs.study}${ver}, snapshot ${inputs.snapshot}, provisional inputs`;
}
const DEFAULT_INPUTS = fileURLToPath(
	new URL('../data/recoverable-study/2026-10-v2/inputs.json', import.meta.url)
);
const DEFAULT_OUT = fileURLToPath(
	new URL(
		'../data/recoverable-study/2026-10-v2/recoverable-study-21-cases-PROVISIONAL.xlsx',
		import.meta.url
	)
);

function argValue(flag: string): string | null {
	const index = process.argv.indexOf(flag);
	if (index === -1) return null;
	const value = process.argv[index + 1];
	if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
	return value;
}

function addSheet(
	wb: any,
	name: string,
	rows: unknown[][],
	widths?: number[]
): void {
	const ws = XLSX.utils.aoa_to_sheet(rows);
	if (widths) ws['!cols'] = widths.map((w) => ({ wch: w }));
	XLSX.utils.book_append_sheet(wb, ws, name);
}

function buildInputsSheet(loaded: LoadedStudyInputs, banner: string): unknown[][] {
	const { inputs, feeds, feedMeta, requirementsMeta } = loaded;
	const rows: unknown[][] = [[banner]];

	rows.push([]);
	rows.push(['STUDY PARAMETERS']);
	rows.push(['Parameter', 'Value', 'Unit', 'Status', 'Source', 'Note']);
	const factor = requirementsMeta[0]?.factor ?? inputs.animal.dryMatterBasis.mixDryMatterGPerKg / (inputs.animal.dryMatterBasis.basisPercent * 10);
	const params: [string, unknown, string, string, string, string][] = [
		['study', inputs.study, '', 'sourced', 'S11', inputs.notice],
		['snapshot', inputs.snapshot, '', 'sourced', 'S2', 'Frozen snapshot folder 2026-10; base feed values loaded unchanged from study-inputs.json.'],
		['provisional', inputs.provisional, 'boolean', 'sourced', 'S11', 'Marked PROVISIONAL, not for publication.'],
		['batchKg', inputs.batchKg, 'kg', 'sourced', 'S11', 'One batch; kg per batch equals kg per tonne.'],
		['animal_class', inputs.animal.class, '', 'sourced', 'S1; S12', 'Vet confirmation pending (S12).'],
		['weight_range_kg', inputs.animal.weightRangeKg, 'kg', 'sourced', 'S1', `Table: ${inputs.animal.table}.`],
		['requirements_basis_dm_pct', inputs.animal.dryMatterBasis.basisPercent, '% DM', 'sourced', 'S1', 'Merck/NRC table basis (90% dry matter).'],
		['mix_assumed_dm_g_per_kg', inputs.animal.dryMatterBasis.mixDryMatterGPerKg, 'g/kg as-fed', inputs.animal.dryMatterBasis.status, 'S11', inputs.animal.dryMatterBasis.note],
		['requirement_conversion_factor', factor, 'x', 'provisional', 'S1; S11', 'mix_assumed_dm_g_per_kg / (requirements_basis_dm_pct * 10) = 870/900.'],
		['cost_tolerance_pct', inputs.costTolerancePct.value, '% above min-cost re-optimisation', inputs.costTolerancePct.status, inputs.costTolerancePct.source_id, inputs.costTolerancePct.note ?? ''],
		['sensitivity_footprint_cap_multiplier', inputs.sensitivity.footprintCapMultiplier.value, 'x starting footprint', inputs.sensitivity.footprintCapMultiplier.status, inputs.sensitivity.footprintCapMultiplier.source_id, inputs.sensitivity.note],
		['sensitivity_cost_tolerances_pct', inputs.sensitivity.costTolerancesPct.join(', '), '% above min-cost', 'sourced', 'S11', inputs.sensitivity.note]
	];
	for (const row of params) rows.push(row);

	rows.push([]);
	rows.push(['REQUIREMENTS (effective as-fed constraints; raw values on 90% DM basis)']);
	rows.push([
		'Requirement',
		'Display',
		'Type',
		'Raw value',
		'Raw unit',
		'Factor',
		'Effective value',
		'Effective unit',
		'Status',
		'Source',
		'Note'
	]);
	for (const req of requirementsMeta) {
		rows.push([
			req.Title,
			req.display,
			req.type,
			req.rawValue,
			req.rawUnit,
			req.factor,
			req.value,
			req.unit,
			req.status,
			req.source_id,
			req.note ?? ''
		]);
	}

	rows.push([]);
	rows.push(['FEEDS (per kg as-fed; inclusion limits in % of mix)']);
	rows.push([
		'Feed',
		'Role',
		'Price EUR/kg',
		'Price status',
		'Price source',
		'Footprint kg CO2-eq/kg',
		'Footprint status',
		'Footprint source',
		'Footprint ref',
		'Footprint proxy',
		'Limit low %',
		'Limit high %',
		'Limit status',
		'Limit source',
		...requirementsMeta.map((req) => `${req.Title} ${req.unit}`),
		'Nutrient status',
		'Nutrient source',
		'Price note',
		'Footprint note',
		'Limit note',
		'Nutrient note'
	]);
	feeds.forEach((feed, i) => {
		const meta = feedMeta[i];
		rows.push([
			meta.Title,
			meta.role,
			feed.price,
			meta.priceStatus,
			meta.priceSource,
			feed.footprint,
			meta.footprintStatus,
			meta.footprintSource,
			meta.footprintRef,
			meta.footprintProxy,
			meta.limitLow,
			meta.limitHigh,
			meta.limitStatus,
			meta.limitSource,
			...requirementsMeta.map((req) => feed[req.Title]),
			meta.nutrientStatus,
			meta.nutrientSource,
			meta.priceNote,
			meta.footprintNote,
			meta.limitNote,
			meta.nutrientNote
		]);
	});

	rows.push([]);
	rows.push(['SHOCKS AND RULES']);
	rows.push(['Shock', 'Type', 'Feed', 'Parameter', 'Value', 'Unit', 'Status', 'Source', 'Note']);
	for (const shock of inputs.shocks) {
		if (shock.type === 'price') {
			rows.push([
				shock.id,
				shock.type,
				shock.feed,
				'price_multiplier',
				shock.multiplier,
				'x base price',
				shock.status,
				shock.source_id,
				shock.description ?? shock.note ?? ''
			]);
		} else {
			const baseline = inputs.feedLimits.find((l) => l.Title === shock.feed)!;
			const effective = baseline.high * (shock.factor ?? 0);
			rows.push(
				[shock.id, shock.type, shock.feed, 'baseline_limit_pct', baseline.high, '% of mix', baseline.status, baseline.source_id, baseline.note ?? ''],
				[shock.id, shock.type, shock.feed, 'rule_factor', shock.factor, 'x baseline limit', shock.status, shock.source_id, shock.rule ?? ''],
				[shock.id, shock.type, shock.feed, 'effective_max_inclusion_pct', effective, '% of mix', shock.status, shock.source_id, shock.note ?? '']
			);
		}
	}

	rows.push([]);
	rows.push(['EXCLUDED FEEDS']);
	rows.push(['Excluded feed', 'Status', 'Reason', 'Source']);
	for (const excluded of inputs.excludedFeeds) {
		rows.push([excluded.Title, excluded.status, excluded.reason, excluded.source_id]);
	}
	return rows;
}

function buildScenariosSheet(results: StudyResults, banner: string): unknown[][] {
	const { inputs, cases, shockedFeedLabel } = results;
	const startCases = cases.filter((c) => c.response === 'STARTING');
	const midCap = cases.find((c) => c.id === 'START_INTERMEDIATE')?.footprintCapKgPerT;
	const rows: unknown[][] = [[banner]];

	rows.push([]);
	rows.push(['STARTING RATIONS']);
	rows.push(['start_id', 'name', 'definition', 'footprint_cap_rule', 'description']);
	const startDefinitions: [string, string, string, string, string][] = [
		[
			'MIN_COST',
			'Minimum cost',
			'Minimum-cost ration satisfying requirements and baseline inclusion limits; no footprint cap.',
			'none',
			startCases.find((c) => c.startId === 'MIN_COST')?.description ?? ''
		],
		[
			'MIN_FOOTPRINT',
			'Minimum carbon footprint',
			'Minimum-footprint ration satisfying requirements and baseline inclusion limits; no cost cap.',
			'none',
			startCases.find((c) => c.startId === 'MIN_FOOTPRINT')?.description ?? ''
		],
		[
			'INTERMEDIATE',
			'Intermediate',
			'Minimum-cost ration with a footprint cap at the midpoint between the min-cost and min-footprint starting footprints.',
			'midpoint between extreme starting footprints',
			`${startCases.find((c) => c.startId === 'INTERMEDIATE')?.description ?? ''} Effective cap: ${midCap ?? 'n/a'} kg CO2-eq/t.`
		]
	];
	for (const row of startDefinitions) rows.push(row);

	rows.push([]);
	rows.push(['SHOCKS']);
	rows.push(['shock_id', 'ingredient', 'mechanism', 'parameters', 'description']);
	for (const shock of inputs.shocks) {
		if (shock.type === 'price') {
			rows.push([
				shock.id,
				shock.feed,
				'price increase',
				`price multiplier ${shock.multiplier} (x base)`,
				`${shockedFeedLabel} price +${Math.round(((shock.multiplier ?? 1) - 1) * 100)}%; shocked price used in all three responses; other prices and inclusion limits unchanged.`
			]);
		} else {
			const baseline = inputs.feedLimits.find((l) => l.Title === shock.feed)!;
			const effective = baseline.high * (shock.factor ?? 0);
			rows.push([
				shock.id,
				shock.feed,
				'limited availability',
				`max inclusion = ${shock.factor} x baseline ${baseline.high}% = ${effective}% of mix (same cap for all three starting rations)`,
				`${shock.rule ?? ''}; prices unchanged. Fixed before looking at re-optimisation results; if cap does not bind for a starting ration, report that (no tuning).`
			]);
		}
	}

	rows.push([]);
	rows.push(['RESPONSES']);
	rows.push(['response_id', 'name', 'constraints', 'description']);
	const responses: [string, string, string, string][] = [
		[
			'UNCHANGED',
			'Keep the mix unchanged',
			'evaluated only (no re-optimisation); requirements, feed/inclusion limits and footprint cap checked separately',
			'Keep the starting ration composition unchanged; evaluate nutrients, feed/inclusion limits, starting-footprint cap and scenario prices. Non-compliant mixes stay in the cases with a flag and note.'
		],
		[
			'MIN_COST',
			'Re-optimise for minimum cost',
			'requirements + inclusion limits/availability + footprint cap at starting footprint',
			'Re-optimise for minimum cost under the scenario prices/availability, nutrient requirements, inclusion limits and footprint cap at the starting ration footprint.'
		],
		[
			'MIN_CHANGE',
			'Re-optimise for minimum change of the mix',
			`requirements + inclusion limits/availability + footprint cap at starting footprint + cost <= ${inputs.costTolerancePct.value}% above the min-cost re-optimisation`,
			`Re-optimise for minimum absolute composition change (L1 distance; moved = half) under the same constraints and a cost ceiling ${inputs.costTolerancePct.value}% above the same start/shock min-cost re-optimisation.`
		]
	];
	for (const row of responses) rows.push(row);

	rows.push([]);
	rows.push(['CASE DEFINITIONS (21)']);
	rows.push(['case_id', 'start_ration', 'shock', 'response', 'description']);
	for (const row of cases) {
		rows.push([row.id, row.startId, row.shock, row.response, row.description]);
	}
	return rows;
}

function appendPairSummaryRows(
	rows: unknown[][],
	title: string,
	pairs: PairSummary[],
	includeEnergyFloor: boolean
): void {
	rows.push([]);
	rows.push([title]);
	const header = [
		'pair_id',
		...(includeEnergyFloor ? ['me_floor_kcal_per_kg'] : []),
		'start_ration',
		'shock',
		'min_cost_status',
		'min_change_status',
		'min_cost_total_abs_change_kg_per_t',
		'min_cost_moved_kg_per_t',
		'min_change_total_abs_change_kg_per_t',
		'min_change_moved_kg_per_t',
		'reduction_total_abs_change_kg_per_t',
		'reduction_moved_kg_per_t',
		'reduction_pct',
		'extra_cost_eur_per_t',
		'extra_cost_pct',
		'eligible',
		'useful',
		'note'
	];
	rows.push(header);
	for (const p of pairs) {
		rows.push([
			p.pairId,
			...(includeEnergyFloor ? [p.energyFloor] : []),
			p.startId,
			p.shock,
			p.minCostStatus,
			p.minChangeStatus,
			p.minCostAbsChangeKgPerT,
			p.minCostMovedKgPerT,
			p.minChangeAbsChangeKgPerT,
			p.minChangeMovedKgPerT,
			p.reductionAbsChangeKgPerT,
			p.reductionMovedKgPerT,
			p.reductionPct,
			p.extraCostEurPerT,
			p.extraCostPct,
			p.eligible ? 'yes' : 'no',
			p.useful ? 'yes' : 'no',
			p.note
		]);
	}
}

function buildCasesSheet(
	results: StudyResults,
	requirementTitles: string[],
	banner: string
): unknown[][] {
	const { cases, pairs, shockedFeedSlug } = results;
	const headers = [
		'case_id',
		'start_ration',
		'shock',
		'response',
		'description',
		'status',
		'compliant',
		'compliance_note',
		'same_as_start',
		'price_basis',
		'cost_eur_per_t',
		'cost_delta_vs_start_eur_per_t',
		'cost_delta_vs_start_pct',
		'min_cost_ref_eur_per_t',
		'cost_limit_eur_per_t',
		'cost_vs_min_cost_pct',
		'footprint_kg_co2e_per_t',
		'footprint_cap_kg_co2e_per_t',
		'footprint_ok',
		'batch_mass_kg',
		`${shockedFeedSlug}_kg_per_t`,
		`${shockedFeedSlug}_share_pct`,
		`${shockedFeedSlug}_max_pct`,
		`${shockedFeedSlug}_within_limit`,
		...requirementTitles.map((title) => `${title}_achieved`),
		'nutrients_ok',
		'absolute_change_kg_per_t',
		'moved_kg_per_t',
		'feed_bounds_ok',
		'feed_bounds_detail',
		'cost_cap_ok',
		'reason'
	];
	const rows: unknown[][] = [[banner], headers];
	for (const row of cases) {
		rows.push([
			row.id,
			row.startId,
			row.shock,
			row.response,
			row.description,
			row.status,
			row.compliant,
			row.complianceNote,
			row.sameAsStart,
			row.priceBasis,
			row.costEurPerT,
			row.costDeltaVsStartEurPerT,
			row.costDeltaVsStartPct,
			row.minCostRefEurPerT,
			row.costLimitEurPerT,
			row.costVsMinCostPct,
			row.footprintKgPerT,
			row.footprintCapKgPerT,
			row.footprintOk,
			row.batchMassKg,
			row.shockedKgPerT,
			row.shockedSharePct,
			row.shockedMaxPct,
			row.shockedWithinLimit,
			...requirementTitles.map((title) => row.nutrients[title]),
			row.nutrientsOk,
			row.absoluteChangeKgPerT,
			row.movedKgPerT,
			row.feedBoundsOk,
			row.feedBoundsDetail,
			row.costCapOk,
			row.reason
		]);
	}
	appendPairSummaryRows(
		rows,
		'PAIR SUMMARY (6 START x SHOCK PAIRS — total absolute change vs moved kg = half)',
		pairs,
		false
	);
	return rows;
}

function buildCompositionsSheet(
	compositions: CompositionRow[],
	feedTitles: string[],
	banner: string
): unknown[][] {
	const headers = ['case_id', ...feedTitles, 'total_kg', 'status'];
	const rows: unknown[][] = [[banner], headers];
	for (const row of compositions) {
		const amounts = row.amounts ?? feedTitles.map(() => null);
		rows.push([row.caseId, ...amounts, row.totalKg, row.status]);
	}
	return rows;
}

function buildChecksSheet(checks: CheckRow[], banner: string): unknown[][] {
	const rows: unknown[][] = [
		[banner],
		['case_id', 'group', 'check', 'target', 'achieved', 'unit', 'ok', 'detail']
	];
	for (const row of checks) {
		rows.push([
			row.caseId,
			row.group,
			row.name,
			row.target,
			row.achieved,
			row.unit,
			row.ok,
			row.detail
		]);
	}
	return rows;
}

function buildSourcesSheet(results: StudyResults, banner: string): unknown[][] {
	const rows: unknown[][] = [
		[banner],
		['source_id', 'topic', 'citation', 'url', 'accessed', 'observed', 'status']
	];
	for (const source of results.inputs.sources) {
		rows.push([
			source.id,
			source.topic,
			source.citation,
			source.url,
			source.accessed,
			source.observed,
			source.status
		]);
	}
	return rows;
}

function buildSensitivitySheet(results: StudyResults, banner: string): unknown[][] {
	const { sensitivity: rowsData, energyFloorPairs, shockedFeedSlug } = results;
	const rows: unknown[][] = [
		[banner],
		['Extra sensitivity runs only — never counted in the 21 cases.'],
		[
			'sensitivity_id',
			'type',
			'start_ration',
			'shock',
			'response',
			'parameter',
			'parameter_value',
			'parameter_unit',
			'status',
			'compliant',
			'cost_eur_per_t',
			'footprint_kg_co2e_per_t',
			'footprint_cap_kg_co2e_per_t',
			'cost_limit_eur_per_t',
			'cost_vs_min_cost_pct',
			'absolute_change_kg_per_t',
			'moved_kg_per_t',
			`${shockedFeedSlug}_kg_per_t`,
			'reason'
		]
	];
	for (const row of rowsData) {
		rows.push([
			row.id,
			row.type,
			row.startId,
			row.shock,
			row.response,
			row.parameterName,
			row.parameterValue,
			row.parameterUnit,
			row.status,
			row.compliant,
			row.costEurPerT,
			row.footprintKgPerT,
			row.footprintCapKgPerT,
			row.costLimitEurPerT,
			row.costVsMinCostPct,
			row.absoluteChangeKgPerT,
			row.movedKgPerT,
			row.shockedKgPerT,
			row.reason
		]);
	}
	if (energyFloorPairs.length > 0) {
		appendPairSummaryRows(
			rows,
			'ENERGY FLOOR PAIR SUMMARY (full design recomputed at each ME floor — total absolute change vs moved kg = half)',
			energyFloorPairs,
			true
		);
	}
	return rows;
}

async function main(): Promise<void> {
	const inputsArg = argValue('--inputs');
	const outArg = argValue('--out');
	const inputsPath = inputsArg ? path.resolve(process.cwd(), inputsArg) : DEFAULT_INPUTS;
	const outPath = outArg ? path.resolve(process.cwd(), outArg) : DEFAULT_OUT;

	const glpk = await (glpkFactory as unknown as () => Promise<any>)();
	const loaded = await loadStudyInputs(inputsPath);
	const results = await runStudy(glpk, loaded);
	const banner = studyBanner(loaded.inputs);

	const wb = XLSX.utils.book_new();
	addSheet(wb, 'Inputs', buildInputsSheet(loaded, banner), [34, 34, 18, 16, 16, 18, 18, 18, 30, 12, 12, 14, 16, 16, 16, 16, 14, 14, 14, 14, 14, 14, 40, 40, 40, 40]);
	addSheet(wb, 'Scenarios', buildScenariosSheet(results, banner), [46, 24, 26, 36, 80]);
	addSheet(wb, 'Cases', buildCasesSheet(results, results.requirementsMeta.map((req) => req.Title), banner), [40, 14, 18, 12, 70, 12, 10, 40, 12, 14, 14, 16, 16, 14, 16, 16, 16, 18, 12, 12, 14, 12, 12, 14, 14, 16, 14, 14, 14, 14, 14, 14, 14, 14, 40, 14, 60]);
	addSheet(
		wb,
		'Compositions',
		buildCompositionsSheet(results.compositions, results.feeds.map((f) => f.Title as string), banner),
		[40, 15, 15, 15, 15, 15, 15, 15, 15, 12, 12]
	);
	addSheet(wb, 'Checks', buildChecksSheet(results.checks, banner), [40, 12, 22, 14, 14, 14, 8, 70]);
	addSheet(wb, 'Sources', buildSourcesSheet(results, banner), [12, 30, 50, 40, 22, 80, 14]);
	addSheet(wb, 'Sensitivity', buildSensitivitySheet(results, banner), [46, 24, 14, 18, 12, 26, 14, 20, 12, 10, 14, 18, 20, 16, 16, 16, 14, 12, 60]);

	const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
	mkdirSync(path.dirname(outPath), { recursive: true });
	writeFileSync(outPath, buffer);
	const sha256 = createHash('sha256').update(buffer).digest('hex');
	const infeasible = results.cases.filter((c) => c.status === 'infeasible' || c.status === 'invalid').length;
	const nonCompliant = results.cases.filter((c) => c.amounts && !c.compliant).length;
	console.log(`cases: ${results.cases.length} (expected 21)`);
	console.log(`infeasible/invalid cases: ${infeasible}; evaluated non-compliant cases: ${nonCompliant}`);
	console.log(`sensitivity rows: ${results.sensitivity.length} (extra, not in the 21)`);
	console.log(`wrote ${outPath}`);
	console.log(`sha256 ${sha256}`);
}

main().catch((error) => {
	console.error(error instanceof Error ? error.stack ?? error.message : error);
	process.exit(1);
});
