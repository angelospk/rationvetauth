import type { Requirement } from '#lib/ration/solver.ts';

export type SavedRationInput = {
	rationName: string;
	producerName: string;
	date: string;
	totalWeight: number;
	tableState: {
		ratios: boolean;
		selfeeds: Array<Record<string, unknown>>;
		extraCols: string[];
		solver?: {
			method: string;
			requirements: Requirement[];
			costPerKg: number;
			footprint: number | null;
		};
	};
};

const MAX_ROWS = 200;
const MAX_COLUMNS = 100;

function finiteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function text(value: unknown, maxLength: number): string | null {
	return typeof value === 'string' && value.length <= maxLength ? value : null;
}

function parseFeed(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const input = value as Record<string, unknown>;
	const row: Record<string, unknown> = {};
	for (const key of ['id', 'Title']) {
		if (input[key] !== undefined) {
			const parsed = text(input[key], 200);
			if (parsed === null) return null;
			row[key] = parsed;
		}
	}
	for (const key of ['weight', 'ratio', 'price', 'footprint']) {
		if (input[key] !== undefined && input[key] !== null) {
			if (!finiteNumber(input[key])) return null;
			row[key] = input[key];
		}
	}
	for (const key of ['public', 'mix']) {
		if (input[key] !== undefined) {
			if (typeof input[key] !== 'boolean') return null;
			row[key] = input[key];
		}
	}
	if (!row.id && !row.Title) return null;
	return row;
}

function parseSolver(value: unknown): SavedRationInput['tableState']['solver'] | null {
	if (value === undefined) return undefined;
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const input = value as Record<string, unknown>;
	const method = text(input.method, 80);
	const requirements = input.requirements;
	if (method === null || !Array.isArray(requirements) || requirements.length > MAX_COLUMNS) return null;
	const parsedRequirements: Requirement[] = [];
	for (const value of requirements) {
		if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
		const requirement = value as Record<string, unknown>;
		const title = text(requirement.Title, 100);
		if (title === null || typeof requirement.type !== 'string' || !finiteNumber(requirement.value)) return null;
		if (requirement.topValue !== undefined && !finiteNumber(requirement.topValue)) return null;
		parsedRequirements.push({
			Title: title,
			type: requirement.type,
			value: requirement.value,
			...(requirement.topValue === undefined ? {} : { topValue: requirement.topValue })
		} as Requirement);
	}
	if (!finiteNumber(input.costPerKg) || (input.footprint !== null && !finiteNumber(input.footprint))) return null;
	return { method, requirements: parsedRequirements, costPerKg: input.costPerKg, footprint: input.footprint as number | null };
}

export function parseSavedRationInput(value: unknown): SavedRationInput | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const input = value as Record<string, unknown>;
	const rationName = text(input.rationName, 200);
	const producerName = text(input.producerName, 200);
	const date = text(input.date, 40);
	if (rationName === null || producerName === null || date === null || !finiteNumber(input.totalWeight)) {
		return null;
	}
	if (!input.tableState || typeof input.tableState !== 'object' || Array.isArray(input.tableState)) return null;
	const state = input.tableState as Record<string, unknown>;
	if (!Array.isArray(state.selfeeds) || state.selfeeds.length > MAX_ROWS) return null;
	if (!Array.isArray(state.extraCols) || state.extraCols.length > MAX_COLUMNS) return null;
	const selfeeds = state.selfeeds.map(parseFeed);
	const extraCols = state.extraCols.map((column) => text(column, 100));
	const solver = parseSolver(state.solver);
	if (selfeeds.some((row) => row === null) || extraCols.some((column) => column === null) || solver === null) return null;
	return {
		rationName,
		producerName,
		date,
		totalWeight: input.totalWeight,
		tableState: {
			ratios: state.ratios === true,
			selfeeds: selfeeds as Array<Record<string, unknown>>,
			extraCols: extraCols as string[],
			...(solver === undefined ? {} : { solver })
		}
	};
}
