<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { getToastStore } from '@skeletonlabs/skeleton';
	import { animals } from '$lib/animaldata';
	import { appState } from '$lib/stores/data.svelte';
	import { authState, pb } from '$lib/pocketbase.svelte';
	import { normalizeGreek } from '$lib/greekfuncts';
	import type { Feed } from '$lib/stores/types';
	import {
		solveRation,
		paretoFront,
		type FeedBound,
		type FeedInput,
		type ParetoPoint,
		type Requirement,
		type SolveResult
	} from '$lib/ration/solver';
	import { getGlpk } from '$lib/ration/glpk';
	import { footprintOf } from '$lib/ration/footprint';
	import { parseNum, templateRequirements, buildSavedState } from '$lib/ration/workspace';
	import { guidanceForFeed } from '$lib/ration/feedGuidance';
	import ParetoChart from '$lib/ration/ParetoChart.svelte';
	import MixDisc, { MIX_COLORS } from '$lib/ration/MixDisc.svelte';
	import References from '$lib/ration/References.svelte';
	import ModeSwitch from '$lib/ration/ModeSwitch.svelte';
	import RationResult from '$lib/ration/RationResult.svelte';
	import { goto } from '$app/navigation';

	let { data } = $props();
	const toastStore = getToastStore();
	const ANIMALS: Record<string, string> = {
		poultry: 'Πουλερικά',
		swine: 'Χοίροι',
		custom: 'Δικές μου απαιτήσεις'
	};
	const TYPES: [string, string][] = [
		['>', '≥ ελάχιστο'],
		['<', '≤ μέγιστο'],
		['=', '= ακριβώς'],
		['-', 'εύρος'],
		['any', 'χωρίς όριο']
	];
	const OP: Record<string, string> = { '>': '≥', '<': '≤', '=': '=', '-': '' };

	type ReqRow = { Title: string; type: string; value: string; top: string };
	type Row = {
		key: string;
		feed: Feed;
		user: boolean;
		price: string;
		low: string;
		high: string;
		fp: string;
	};

	let animal = $state('poultry');
	let category = $state('');
	let stage = $state('');
	let reqRows = $state<ReqRow[]>([]);
	let ignored = $state<string[]>([]);
	let addMetric = $state('');
	let batch = $state('100');
	let rows = $state<Row[]>([]);
	let query = $state('');
	let capText = $state('');
	let rationName = $state('');
	let producerName = $state(authState.user?.name ?? '');
	let date = $state(new Date().toISOString().slice(0, 10));

	let result = $state<SolveResult | null>(null);
	let pareto = $state<ParetoPoint[]>([]);
	let solvedRows = $state<Row[]>([]);
	let solvedKey = $state('');
	let solvedBatch = $state(100);
	let message = $state('');
	let busy = $state(false);
	let paretoBusy = $state(false);
	let examLock = $derived(Boolean(data?.examLock));
	let resultEl: HTMLElement | undefined = $state();
	let tab = $state<'feeds' | 'reqs'>('feeds');
	let guidanceDismissed = $state<string[]>([]);
	let savedRequirementNames = $state<string[]>([]);
	let selectedSavedRequirement = $state('');
	let draftReady = $state(false);
	let importInput = $state<HTMLInputElement>();
	let showReferences = $state(true);

	const nf = (n: number, d = 2) =>
		n.toLocaleString('el-GR', { minimumFractionDigits: d, maximumFractionDigits: d });
	const short = (n: number) => n.toLocaleString('el-GR', { maximumFractionDigits: 3 });
	let metricMap = $derived(new Map(appState.metrics.map((m) => [m.Title, m])));
	const metric = (t: string) => metricMap.get(t);
	const label = (t: string) => metric(t)?.gr || t;
	const units = (t: string) => metric(t)?.units || '';

	let categories = $derived(animal === 'custom' ? [] : Object.keys((animals as any)[animal] ?? {}));
	let stages = $derived(category ? Object.keys((animals as any)[animal]?.[category] ?? {}) : []);
	let freeMetrics = $derived(
		appState.metrics.filter(
			(m) => !['Title', 'weight'].includes(m.Title) && !reqRows.some((r) => r.Title === m.Title)
		)
	);
	let activeReqs = $derived(reqRows.filter((r) => r.type !== 'any').length);

	function loadTemplate() {
		const { reqs, ignored: skip } = templateRequirements(
			animals,
			animal,
			category,
			stage,
			appState.metrics.map((m) => m.Title)
		);
		reqRows = reqs.map((r) => ({
			Title: r.Title,
			type: r.type,
			value: String(r.value),
			top: r.topValue != null ? String(r.topValue) : ''
		}));
		ignored = skip;
	}

	$effect(() => {
		if (
			animal !== 'custom' &&
			category &&
			stage &&
			appState.metrics.length > 0 &&
			reqRows.length === 0 &&
			ignored.length > 0
		) {
			loadTemplate();
		}
	});

	// ---- feeds -------------------------------------------------------------
	function loadPrices(): Record<string, string> {
		try {
			return JSON.parse(localStorage.getItem('rv.prices') || '{}');
		} catch {
			return {};
		}
	}
	function rememberPrice(r: Row) {
		try {
			const m = loadPrices();
			m[r.key] = r.price;
			localStorage.setItem('rv.prices', JSON.stringify(m));
		} catch {
			/* storage blocked: price stays in the page only */
		}
	}
	const keyOf = (f: Feed, user: boolean) => (user ? `u:${f.id}` : `p:${f.Title}`);
	let searchIndex = $derived([
		...appState.userFeeds.map((f) => ({
			key: keyOf(f, true),
			f,
			user: true,
			norm: normalizeGreek(`${f.Title ?? ''} ${(f as any).keywords ?? ''}`.toLocaleLowerCase('el'))
		})),
		...appState.feeds.map((f) => ({
			key: keyOf(f, false),
			f,
			user: false,
			norm: normalizeGreek(`${f.Title ?? ''} ${(f as any).keywords ?? ''}`.toLocaleLowerCase('el'))
		}))
	]);
	let matches = $derived.by(() => {
		const q = normalizeGreek(query.trim().toLocaleLowerCase('el'));
		if (!q) return [];
		const taken = new Set(rows.map((r) => r.key));
		const out: { f: Feed; user: boolean }[] = [];
		for (const item of searchIndex) {
			if (taken.has(item.key) || !item.norm.includes(q)) continue;
			out.push({ f: item.f, user: item.user });
			if (out.length === 8) break;
		}
		return out;
	});
	function addFeed(f: Feed, user: boolean) {
		const key = keyOf(f, user);
		const saved = loadPrices()[key];
		const publicPrice = !user ? appState.marketPrices.find((item) => item.feed === f.id)?.price : undefined;
		const fp = user ? null : footprintOf(f.Title)?.value;
		rows.push({
			key,
			feed: f,
			user,
			price: saved ?? (publicPrice != null ? String(publicPrice) : (f.price && f.price > 0 ? String(f.price) : '')),
			low: '',
			high: '',
			fp: fp != null ? String(fp) : ''
		});
		query = '';
	}
	function feedDetails(f: Feed) {
		return ['DryMatter', 'CrudeProtein', 'Fat', 'CrudeFiber', 'Ash', 'Calcium', 'Phosphorus']
			.map((key) => `${label(key)}: ${f[key as keyof Feed] ?? '—'} ${units(key)}`)
			.join(' · ');
	}
	let recommendedFeeds = $derived.by(() => {
		const needs = reqRows.filter((r) => r.type !== 'any');
		const taken = new Set(rows.map((r) => r.feed.id || r.feed.Title));
		if (!needs.length) return [] as Feed[];
		return [...appState.feeds, ...appState.userFeeds]
			.filter((f) => !taken.has(f.id || f.Title))
			.map((f) => ({
				feed: f,
				score: needs.reduce((sum, req) => {
					const value = Number(f[req.Title as keyof Feed]);
					return sum + (Number.isFinite(value) && value > 0 ? 1 : 0);
				}, 0)
			}))
			.filter((x) => x.score > 0)
			.sort((a, b) => b.score - a.score)
			.slice(0, 4)
			.map((x) => x.feed);
	});
	function exportFeeds() {
		const fields = [
			'Title',
			'DryMatter',
			'CrudeProtein',
			'Fat',
			'CrudeFiber',
			'Ash',
			'Calcium',
			'Phosphorus',
			'price'
		];
		const csv = [
			fields.join(','),
			...appState.userFeeds.map((f) =>
				fields.map((k) => JSON.stringify(f[k as keyof Feed] ?? '')).join(',')
			)
		].join('\n');
		const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = 'rationvet-feeds.csv';
		a.click();
		URL.revokeObjectURL(a.href);
	}
	async function importFeeds(file: File) {
		const text = await file.text();
		const lines = text.split(/\r?\n/).filter(Boolean);
		if (lines.length < 2) {
			message = 'Το CSV δεν έχει γραμμές τροφών.';
			return;
		}
		const parseCsvLine = (line: string) => {
			const values: string[] = [];
			let value = '';
			let quoted = false;
			for (let i = 0; i < line.length; i++) {
				const char = line[i];
				if (char === '"' && quoted && line[i + 1] === '"') {
					value += '"';
					i++;
					continue;
				}
				if (char === '"') {
					quoted = !quoted;
					continue;
				}
				if (char === ',' && !quoted) {
					values.push(value);
					value = '';
					continue;
				}
				value += char;
			}
			values.push(value);
			return values;
		};
		const fields = parseCsvLine(lines[0]).map((x) => x.trim());
		let added = 0;
		for (const line of lines.slice(1)) {
			const values = parseCsvLine(line).slice(0, fields.length);
			const next: Record<string, any> = { user: authState.user?.id };
			fields.forEach((field, i) => {
				next[field] = field === 'Title' ? values[i] : (parseNum(values[i]) ?? 0);
			});
			if (next.Title) {
				try {
					const saved = await pb.collection('feeds').create(next);
					appState.userFeeds = [saved as Feed, ...appState.userFeeds];
					added++;
				} catch {
					/* report after the batch */
				}
			}
		}
		message = added ? `Εισήχθησαν ${added} τροφές.` : 'Δεν εισήχθη καμία τροφή.';
	}
	function draftForManual() {
		const W = parseNum(batch) ?? 100;
		const amount = W / Math.max(rows.length, 1);
		return {
			rationName: rationName || 'Πρόχειρο σιτηρέσιο',
			producerName,
			date,
			totalWeight: W,
			tableState: {
				ratios: false,
				extraCols: reqRows.map((r) => r.Title),
				selfeeds: rows.map((r) => ({
					...(r.user ? { id: r.feed.id, public: false } : { Title: r.feed.Title, public: true }),
					weight:
						optimal && solvedRows.find((s) => s.key === r.key)
							? optimal.amounts[solvedRows.findIndex((s) => s.key === r.key)]
							: amount,
					price: parseNum(r.price) ?? 0,
					footprint: parseNum(r.fp)
				}))
			}
		};
	}
	function handoffDraft() {
		try {
			sessionStorage.setItem(
				'rv.handoff',
				JSON.stringify(optimal && !stale ? savedState() : draftForManual())
			);
		} catch {
			message = 'Δεν μπόρεσε να κρατηθεί το πρόχειρο.';
		}
	}

	// ---- solve -------------------------------------------------------------
	let paretoBaseKey = $derived(
		JSON.stringify([batch, reqRows, rows.map((r) => [r.key, r.price, r.low, r.high, r.fp])])
	);
	let inputsKey = $derived(
		JSON.stringify([
			batch,
			capText,
			reqRows,
			rows.map((r) => [r.key, r.price, r.low, r.high, r.fp])
		])
	);
	let stale = $derived(result !== null && inputsKey !== solvedKey);
	let missingFp = $derived(rows.filter((r) => parseNum(r.fp) === null).map((r) => r.feed.Title));
	let suggestions = $derived(
		rows
			.map((r) => ({ row: r, guidance: guidanceForFeed(r.feed) }))
			.filter(
				(s) => !guidanceDismissed.includes(s.row.key) && (s.row.low === '' || s.row.high === '')
			)
	);

	function saveAutoDraft() {
		try {
			sessionStorage.setItem(
				'rv.auto-draft',
				JSON.stringify({
					animal,
					category,
					stage,
					reqRows,
					ignored,
					batch,
					rows,
					capText,
					rationName,
					producerName,
					date,
					tab
				})
			);
		} catch {
			/* storage unavailable */
		}
	}
	function restoreAutoDraft() {
		try {
			const raw = sessionStorage.getItem('rv.auto-draft');
			if (!raw) {
				draftReady = true;
				return;
			}
			const d = JSON.parse(raw);
			animal = d.animal ?? animal;
			category = d.category ?? '';
			stage = d.stage ?? '';
			reqRows = d.reqRows ?? [];
			ignored = d.ignored ?? [];
			batch = d.batch ?? batch;
			rows = d.rows ?? [];
			capText = d.capText ?? '';
			rationName = d.rationName ?? '';
			producerName = d.producerName ?? producerName;
			date = d.date ?? date;
			tab = d.tab ?? tab;
		} catch {
			/* ignore an old or broken draft */
		}
		draftReady = true;
	}
	function restoreManualHandoff() {
		try {
			const raw = sessionStorage.getItem('rv.handoff');
			if (!raw) return;
			const handoff = JSON.parse(raw);
			if (!handoff?.tableState?.selfeeds) return;
			const next: Row[] = [];
			for (const item of handoff.tableState.selfeeds) {
				const feed = item.id
					? [...appState.userFeeds, ...appState.feeds].find((f) => f.id === item.id)
					: appState.feeds.find((f) => f.Title === item.Title);
				if (!feed) continue;
				next.push({
					key: keyOf(feed, Boolean(item.id && appState.userFeeds.some((f) => f.id === item.id))),
					feed,
					user: Boolean(item.id && appState.userFeeds.some((f) => f.id === item.id)),
					price: String(item.price ?? feed.price ?? ''),
					low: '',
					high: '',
					fp: String(item.footprint ?? footprintOf(feed.Title)?.value ?? '')
				});
			}
			if (next.length) {
				rows = next;
				batch = String(handoff.totalWeight || batch);
				rationName = handoff.rationName ?? rationName;
				producerName = handoff.producerName ?? producerName;
			}
			sessionStorage.removeItem('rv.handoff');
		} catch {
			/* ignore malformed handoff */
		}
	}
	function saveRequirements() {
		const name = window.prompt('Όνομα για αυτές τις απαιτήσεις');
		if (!name?.trim() || reqRows.length === 0) return;
		try {
			const all = JSON.parse(localStorage.getItem('rv.requirement-presets') || '{}');
			all[name.trim()] = reqRows;
			localStorage.setItem('rv.requirement-presets', JSON.stringify(all));
			savedRequirementNames = Object.keys(all);
			toastStore.trigger({ message: 'Οι απαιτήσεις αποθηκεύτηκαν.', background: 'bg-green-700' });
		} catch {
			message = 'Δεν μπόρεσαν να αποθηκευτούν οι απαιτήσεις.';
		}
	}
	function loadRequirements(name: string) {
		try {
			const all = JSON.parse(localStorage.getItem('rv.requirement-presets') || '{}');
			reqRows = all[name] ?? reqRows;
		} catch {
			/* ignore */
		}
	}

	$effect(() => {
		if (typeof window !== 'undefined' && draftReady) saveAutoDraft();
	});

	function readInputs() {
		const W = parseNum(batch);
		if (W === null || W <= 0) return 'Γράψε μέγεθος παρτίδας σε kg (π.χ. 100).';
		const requirements: Requirement[] = [];
		for (const r of reqRows) {
			if (r.type === 'any') continue;
			const value = parseNum(r.value);
			const top = parseNum(r.top);
			if (value === null) return `Γράψε αριθμό για την απαίτηση «${label(r.Title)}».`;
			if (r.type === '-' && (top === null || top < value))
				return `Γράψε άνω όριο για το εύρος της απαίτησης «${label(r.Title)}».`;
			requirements.push({ Title: r.Title, type: r.type, value, topValue: top ?? undefined });
		}
		if (requirements.length === 0)
			return 'Διάλεξε ζώο και στάδιο ή πρόσθεσε τουλάχιστον μία απαίτηση.';
		const feedBounds: FeedBound[] = [];
		for (const [i, r] of rows.entries()) {
			if (r.low.trim() === '' && r.high.trim() === '') continue;
			const low = r.low.trim() === '' ? 0 : parseNum(r.low);
			const high = r.high.trim() === '' ? 100 : parseNum(r.high);
			if (low === null || high === null || low < 0 || high > 100 || low > high)
				return `Έλεγξε τα όρια % για «${r.feed.Title}» (0 έως 100, ελάχ. ≤ μέγ.).`;
			feedBounds.push({ Title: r.feed.Title ?? '', index: i, has: true, low, high });
		}
		const negative = rows.find((r) => (parseNum(r.fp) ?? 0) < 0);
		if (negative) return `Το αποτύπωμα για «${negative.feed.Title}» δεν μπορεί να είναι αρνητικό.`;
		const cap = capText.trim() === '' ? undefined : parseNum(capText);
		if (cap === null || (cap !== undefined && cap < 0))
			return 'Το μέγιστο αποτύπωμα πρέπει να είναι αριθμός.';
		const feeds: FeedInput[] = rows.map((r) => ({
			...$state.snapshot(r.feed),
			price: parseNum(r.price) ?? NaN,
			footprint: parseNum(r.fp)
		}));
		return { W, requirements, feedBounds, cap, feeds };
	}

	let solveSeq = 0;
	let cachedParetoKey = '';
	async function solve() {
		if (examLock) return;
		message = '';
		const input = readInputs();
		if (typeof input === 'string') {
			message = input;
			return;
		}
		// Snapshot the inputs now: the user can keep editing while GLPK runs.
		const seq = ++solveSeq;
		const snapRows = $state.snapshot(rows) as Row[];
		const snapKey = inputsKey;
		const snapBaseKey = paretoBaseKey;
		const allHaveFootprint = input.feeds.every((f) => f.footprint != null);
		const needPareto = allHaveFootprint && (snapBaseKey !== cachedParetoKey || pareto.length === 0);
		busy = true;
		paretoBusy = false;
		try {
			const glpk = await getGlpk();
			const base = {
				feeds: input.feeds,
				requirements: input.requirements,
				feedBounds: input.feedBounds,
				totalWeight: input.W
			};
			const res = await solveRation(glpk, { ...base, footprintCap: input.cap });
			if (seq !== solveSeq) return; // a newer solve started; drop this result

			// Commit the optimal (or error) result immediately before computing Pareto.
			result = res;
			solvedRows = snapRows;
			solvedBatch = input.W;
			solvedKey = snapKey;
			busy = false;

			await tick();
			if (window.innerWidth < 900) resultEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });

			if (res.status === 'optimal' && allHaveFootprint) {
				if (needPareto) {
					pareto = [];
					cachedParetoKey = '';
					paretoBusy = true;
					const pf = await paretoFront(glpk, base, 8, input.cap === undefined ? res : undefined);
					if (seq !== solveSeq) return;
					if (pf.status === 'optimal') {
						pareto = pf.points;
						cachedParetoKey = snapBaseKey;
					}
				}
			} else {
				pareto = [];
				cachedParetoKey = '';
			}
		} catch (e) {
			if (seq === solveSeq) {
				message = 'Ο επιλυτής δεν ξεκίνησε. Ανανέωσε τη σελίδα και δοκίμασε ξανά.';
			}
			console.error(e);
		} finally {
			if (seq === solveSeq) {
				busy = false;
				paretoBusy = false;
			}
		}
	}

	const ceil4 = (v: number) => Math.ceil(v * 10000 - 1e-6) / 10000;
	function useCap(v: number | null) {
		capText = v === null ? '' : String(ceil4(v));
		solve();
	}

	let optimal = $derived(result?.status === 'optimal' ? result : null);
	let mix = $derived(
		optimal
			? solvedRows
					.map((r, i) => ({
						name: r.feed.Title ?? '',
						kg: optimal!.amounts[i],
						color: MIX_COLORS[i % MIX_COLORS.length]
					}))
					.filter((m) => m.kg > 1e-6)
					.sort((a, b) => b.kg - a.kg)
			: []
	);
	let selection = $derived(
		animal === 'custom'
			? 'Δικές μου απαιτήσεις'
			: stage
				? `${category.split(' / ')[0]} · ${stage}`
				: ''
	);
	let passed = $derived(optimal ? optimal.checks.filter((c) => c.ok).length : 0);
	let capValue = $derived(parseNum(capText));
	let cheapest = $derived(pareto[0]);
	let greenest = $derived(pareto[pareto.length - 1]);
	let trade = $derived.by(() => {
		if (!optimal || !cheapest || optimal.footprint === null || pareto.length < 2) return '';
		const extra = optimal.cost - cheapest.cost;
		if (extra < 0.005)
			return 'Αυτή είναι η φθηνότερη λύση. Πάτα ένα σημείο για πιο «πράσινο» μείγμα.';
		const cut = 100 * (1 - optimal.footprint / cheapest.footprint);
		return `Με ${nf(extra)} € επιπλέον ανά παρτίδα (+${nf((100 * extra) / cheapest.cost, 1)}%), το αποτύπωμα πέφτει κατά ${nf(cut, 1)}% σε σχέση με τη φθηνότερη λύση.`;
	});

	function savedState() {
		return buildSavedState({
			rationName: rationName || 'Σιτηρέσιο ' + date,
			producerName: producerName || authState.user?.name || '',
			date,
			totalWeight: solvedBatch,
			rows: solvedRows.map((r, i) => ({
				feed: r.feed,
				price: parseNum(r.price) ?? 0,
				footprint: parseNum(r.fp),
				amount: optimal!.amounts[i]
			})),
			requirements: optimal!.checks.map((c) => ({
				Title: c.Title,
				type: c.type,
				value: c.target,
				topValue: c.topValue
			})),
			costPerKg: optimal!.costPerKg,
			footprint: optimal!.footprint
		});
	}

	/** Hand the solved mix to the manual table (read once by /newration). */
	function continueManually() {
		handoffDraft();
		goto('/newration');
	}

	async function save() {
		if (!optimal || !authState.user) return;
		const record = savedState();
		try {
			const res = await fetch('/api/me/rations', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(record)
			});
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const saved = await res.json();
			appState.userRations = [...appState.userRations, saved as any];
			toastStore.trigger({ message: 'Το σιτηρέσιο αποθηκεύτηκε.', background: 'bg-green-700' });
		} catch (e) {
			console.error(e);
			toastStore.trigger({ message: 'Δεν αποθηκεύτηκε. Δοκίμασε ξανά.', background: 'bg-red-700' });
		}
	}

	onMount(() => {
		restoreAutoDraft();
		restoreManualHandoff();
		try {
			savedRequirementNames = Object.keys(
				JSON.parse(localStorage.getItem('rv.requirement-presets') || '{}')
			);
		} catch {
			savedRequirementNames = [];
		}
		const warm = () => void getGlpk().catch(() => {});
		let idleId: number | undefined;
		let timeoutId: ReturnType<typeof setTimeout> | undefined;
		if (typeof window.requestIdleCallback === 'function') {
			idleId = window.requestIdleCallback(warm);
		} else {
			timeoutId = setTimeout(warm, 800);
		}

		return () => {
			if (idleId !== undefined && typeof window.cancelIdleCallback === 'function') {
				window.cancelIdleCallback(idleId);
			}
			if (timeoutId !== undefined) clearTimeout(timeoutId);
		};
	});
</script>

<svelte:head><title>Νέο σιτηρέσιο · Σιτηρέσια</title></svelte:head>

<div class="ws">
	<div class="print-head" aria-hidden="true">
		<h1>{rationName || 'Σιτηρέσιο'}</h1>
		<p>{producerName || 'Χωρίς παραγωγό'} · {date} · {batch} kg</p>
	</div>
	<div class="title">
		<div class="tleft">
			<h1>Νέο σιτηρέσιο</h1>
			<ModeSwitch current="auto" onbeforechange={handoffDraft} />
		</div>
		<div class="tright">
			{#if selection}<span class="muted">{selection}</span>{/if}
			<a class="jump" href="#result">Αποτέλεσμα ↓</a>
		</div>
	</div>

	<div class="grid">
		<div class="inputs">
			<div class="fields">
				<label
					>Ζώο
					<select
						bind:value={animal}
						onchange={() => {
							category = '';
							stage = '';
							ignored = [];
							// a template from another animal must not stay active (custom keeps it as a start)
							if (animal === 'custom') tab = 'reqs';
							else reqRows = [];
						}}
					>
						{#each Object.entries(ANIMALS) as [v, t]}<option value={v}>{t}</option>{/each}
					</select>
				</label>
				{#if animal !== 'custom'}
					<label
						>Κατηγορία
						<select
							bind:value={category}
							onchange={() => {
								stage = '';
								reqRows = [];
								ignored = [];
							}}
						>
							<option value="">Διάλεξε</option>
							{#each categories as c}<option value={c}>{c.split(' / ')[0]}</option>{/each}
						</select>
					</label>
					<label
						>Στάδιο
						<select bind:value={stage} onchange={loadTemplate} disabled={!category}>
							<option value="">Διάλεξε</option>
							{#each stages as st}<option value={st}
									>{st}{category.includes('εβδ') ? ' εβδ.' : ''}</option
								>{/each}
						</select>
					</label>
				{/if}
				<label
					>Παρτίδα (kg)
					<input inputmode="decimal" bind:value={batch} />
				</label>
			</div>
			{#if ignored.length}
				<p class="note">Χωρίς στήλη τροφής, εκτός υπολογισμού: {ignored.join(', ')}.</p>
			{/if}

			<div class="tabs" role="tablist" aria-label="Είσοδοι">
				<button role="tab" aria-selected={tab === 'feeds'} onclick={() => (tab = 'feeds')}
					>Τροφές <span>{rows.length}</span></button
				>
				<button role="tab" aria-selected={tab === 'reqs'} onclick={() => (tab = 'reqs')}
					>Απαιτήσεις <span>{activeReqs}</span></button
				>
			</div>

			{#if tab === 'feeds'}
				<div role="tabpanel" class="panel">
					<div class="feed-tools">
						<strong>Εργαλεία τροφών</strong>
						<button class="ghostbtn" onclick={exportFeeds}>Εξαγωγή CSV</button>
						<button class="ghostbtn" onclick={() => importInput?.click()}>Εισαγωγή CSV</button>
						<input
							bind:this={importInput}
							class="hidden"
							type="file"
							accept=".csv,text/csv"
							onchange={(e) => e.currentTarget.files?.[0] && importFeeds(e.currentTarget.files[0])}
						/>
					</div>
					<input
						class="search"
						type="search"
						bind:value={query}
						placeholder="Αναζήτηση στις {appState.feeds.length} τροφές{authState.user
							? ' και στις δικές μου'
							: ''}"
						aria-label="Αναζήτηση τροφής"
					/>
					{#if query.trim()}
						<div class="matches">
							{#each matches as m}
								<button onclick={() => addFeed(m.f, m.user)}
									>＋ {m.f.Title}{#if m.user}<small> · δική μου</small>{/if}</button
								>
							{:else}
								<small>Δεν βρέθηκε τροφή.</small>
							{/each}
						</div>
					{/if}

					{#if rows.length === 0}
						<p class="muted empty">
							Δεν έχεις προσθέσει τροφές. Ξεκίνα π.χ. με καλαμπόκι, κριθάρι, μπιζέλι, σόγιας - 48,
							ανθρακικό ασβέστιο και αλάτι.
						</p>
					{:else}
						<div class="feeds">
							<div class="fhead" aria-hidden="true">
								<span>Τροφή</span><span>€/kg</span><span>Ελάχ. %</span><span>Μέγ. %</span><span
									>CO₂-eq<sup>¹</sup></span
								><span></span>
							</div>
							{#each rows as r, i (r.key)}
								<div class="feed">
									<div class="fname">
										<i class="sw" style="background:{MIX_COLORS[i % MIX_COLORS.length]}"></i>{r.feed
											.Title}
										<details class="feed-detail">
											<summary aria-label="Λεπτομέρειες {r.feed.Title}"
												><svg viewBox="0 0 24 24" aria-hidden="true"
													><circle cx="11" cy="11" r="6.5" /><path d="m16 16 5 5" /></svg
												></summary
											><small>{feedDetails(r.feed)}</small>
										</details>
									</div>
									<label
										><span>€/kg</span><input
											inputmode="decimal"
											bind:value={r.price}
											onchange={() => rememberPrice(r)}
											placeholder="τιμή"
											aria-label="Τιμή {r.feed.Title}"
										/></label
									>
									<label
										><span>Ελάχ. %</span><input
											inputmode="decimal"
											bind:value={r.low}
											placeholder="0"
											aria-label="Ελάχιστο % {r.feed.Title}"
										/></label
									>
									<label
										><span>Μέγ. %</span><input
											inputmode="decimal"
											bind:value={r.high}
											placeholder="100"
											aria-label="Μέγιστο % {r.feed.Title}"
										/></label
									>
									<label
										><span>CO₂-eq¹</span><input
											inputmode="decimal"
											bind:value={r.fp}
											placeholder="—"
											aria-label="Αποτύπωμα {r.feed.Title}"
										/></label
									>
									<button
										class="x"
										aria-label="Αφαίρεση {r.feed.Title}"
										onclick={() => rows.splice(i, 1)}>×</button
									>
								</div>
							{/each}
						</div>
					{/if}

					{#if suggestions.length > 0}
						<div class="suggestions" aria-label="Ενδεικτικές προτάσεις ορίων">
							<div class="suggestion-head">
								<strong>Ενδεικτικά όρια τροφών</strong><small>Έλεγξέ τα πριν τα δεχτείς</small>
							</div>
							{#each suggestions as s (s.row.key)}
								<div class="suggestion">
									<span class="hint" aria-hidden="true">i</span>
									<div>
										<strong>{s.row.feed.Title}</strong>
										<p>{s.guidance.reason}</p>
										<small
											>{s.guidance.source} ·
											<a href={s.guidance.sourceUrl} target="_blank" rel="noopener">πηγή</a></small
										>
									</div>
									<button
										class="accept"
										onclick={() => {
											s.row.low = String(s.guidance.min);
											s.row.high = String(s.guidance.max);
										}}>Δέξου {s.guidance.min}–{s.guidance.max}%</button
									>
									<button
										class="dismiss"
										aria-label="Απόρριψη πρότασης για {s.row.feed.Title}"
										onclick={() => (guidanceDismissed = [...guidanceDismissed, s.row.key])}
										>×</button
									>
								</div>
							{/each}
						</div>
					{/if}

					<div class="cap">
						<div class="caprow">
							<div>
								<h3>Μέγιστο αποτύπωμα</h3>
								<small>kg CO₂-eq/kg μείγματος · προαιρετικό</small>
							</div>
							<input
								class="capin"
								inputmode="decimal"
								bind:value={capText}
								placeholder="Χωρίς όριο"
								aria-label="Μέγιστο αποτύπωμα"
							/>
						</div>
						{#if pareto.length > 1}
							<input
								type="range"
								min={greenest.footprint}
								max={cheapest.footprint}
								step="0.0005"
								value={parseNum(capText) ?? cheapest.footprint}
								oninput={(e) => (capText = String(ceil4(+e.currentTarget.value)))}
								onchange={solve}
								aria-label="Ρύθμιση μέγιστου αποτυπώματος"
							/>
							<div class="scale">
								<small>{nf(greenest.footprint, 3)}</small><small>{nf(cheapest.footprint, 3)}</small>
							</div>
						{/if}
						{#if missingFp.length > 0}
							<small
								>Λείπει αποτύπωμα για: {missingFp.join(', ')}. Γράψ' το στη στήλη CO₂-eq για να
								μετρηθεί.</small
							>
						{:else}
							<small class="caphelp"
								>Το όριο εφαρμόζεται στο σταθμισμένο αποτύπωμα του τελικού μείγματος.</small
							>
						{/if}
						<small class="foot"
							>¹ kg CO₂-eq ανά kg τροφής, από INRAE-CIRAD-AFZ Feed Tables / ECOALIM [2]. Μπορείς να
							το αλλάξεις.</small
						>
					</div>
					{#if recommendedFeeds.length}
						<div class="recommendations" aria-label="Προτεινόμενες τροφές">
							<strong>Προτεινόμενες τροφές για τις απαιτήσεις σου</strong><small
								>Βασίζονται στα διαθέσιμα θρεπτικά στοιχεία. Έλεγξε πάντα την ανάλυση.</small
							>
							<div>
								{#each recommendedFeeds as f}<button
										class="recommend"
										onclick={() => addFeed(f, Boolean(f.user))}>{f.Title}<span>＋</span></button
									>{/each}
							</div>
						</div>
					{/if}
				</div>
			{:else}
				<div role="tabpanel" class="panel">
					{#if reqRows.length === 0}
						<p class="muted empty">
							Διάλεξε κατηγορία και στάδιο για να φορτωθούν οι απαιτήσεις, ή πρόσθεσε δικές σου.
						</p>
					{:else}
						<div class="reqs">
							{#each reqRows as r, i (r.Title)}
								<div class="req">
									<div class="rname">{label(r.Title)} <small>{units(r.Title)}</small></div>
									<select bind:value={r.type} aria-label="Τύπος για {label(r.Title)}">
										{#each TYPES as [v, t]}<option value={v}>{t}</option>{/each}
									</select>
									{#if r.type !== 'any'}
										<input
											inputmode="decimal"
											bind:value={r.value}
											aria-label="Τιμή για {label(r.Title)}"
										/>
									{:else}<span></span>{/if}
									<button
										class="x"
										aria-label="Αφαίρεση {label(r.Title)}"
										onclick={() => reqRows.splice(i, 1)}>×</button
									>
									{#if r.type === '-'}
										<input
											class="top"
											inputmode="decimal"
											bind:value={r.top}
											placeholder="άνω όριο"
											aria-label="Άνω όριο για {label(r.Title)}"
										/>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
					<label class="add"
						>Πρόσθεσε απαίτηση
						<select
							bind:value={addMetric}
							onchange={() => {
								if (addMetric) reqRows.push({ Title: addMetric, type: '>', value: '', top: '' });
								addMetric = '';
							}}
						>
							<option value="">Θρεπτικό συστατικό</option>
							{#each freeMetrics as m}<option value={m.Title}
									>{m.gr} {m.units ? `(${m.units})` : ''}</option
								>{/each}
						</select>
					</label>
					<div class="requirement-actions">
						<button class="ghostbtn" onclick={saveRequirements} disabled={reqRows.length === 0}
							>Αποθήκευσε αυτές τις απαιτήσεις</button
						>
						{#if savedRequirementNames.length > 0}<select
								bind:value={selectedSavedRequirement}
								onchange={() =>
									selectedSavedRequirement && loadRequirements(selectedSavedRequirement)}
								aria-label="Φόρτωσε αποθηκευμένες απαιτήσεις"
								><option value="">Φόρτωσε αποθηκευμένες απαιτήσεις</option
								>{#each savedRequirementNames as n}<option value={n}>{n}</option>{/each}</select
							>{/if}
					</div>
					<small class="foot"
						>Τιμές ανά kg μείγματος. Πρότυπα: Φλώρου-Πανέρη κ.ά. 2013 [1]. Οι ενδεικτικές προτάσεις
						είναι σημεία εκκίνησης και χρειάζονται έλεγχο από ειδικό.</small
					>
				</div>
			{/if}

			<details class="meta">
				<summary>Στοιχεία σιτηρεσίου</summary>
				<div class="metafields">
					<label
						>Όνομα σιτηρεσίου<input
							bind:value={rationName}
							placeholder="π.χ. Ορνίθια ανάπτυξης"
						/></label
					>
					<label>Παραγωγός<input bind:value={producerName} /></label>
					<label>Ημερομηνία<input type="date" bind:value={date} /></label>
				</div>
			</details>
		</div>

		<section class="result" id="result" bind:this={resultEl} aria-labelledby="h-res">
			<div class="rhead">
				<h2 id="h-res">Σύνθεση μείγματος</h2>
				{#if busy}<span class="state">Υπολογισμός…</span>
				{:else if stale}<span class="state warn">Χρειάζεται νέος υπολογισμός</span>
				{:else if optimal}<span class="state ok">✓ Λύθηκε</span>
				{:else if result}<span class="state bad"
						>✗ {result.status === 'infeasible' ? 'Ανέφικτο' : 'Λείπουν στοιχεία'}</span
					>
				{:else}<span class="muted">{short(parseNum(batch) ?? 0)} kg</span>{/if}
			</div>

			{#if !result}
				<p class="muted lead">
					Διάλεξε ζώο και στάδιο, πρόσθεσε τροφές με τιμή και πάτα «Βρες το φθηνότερο μείγμα».
				</p>
			{:else if result.status !== 'optimal'}
				<div class="error">
					<h3>
						{result.status === 'infeasible'
							? 'Κανένα μείγμα δεν τα καλύπτει όλα'
							: 'Λείπουν στοιχεία'}
					</h3>
					<ul>
						{#each result.reasons as r}<li>
								{r.replace(/^(\w+):/, (_, t) => label(t) + ':')}
							</li>{/each}
					</ul>
					{#if result.status === 'infeasible'}
						<p>
							Πρόσθεσε τροφή πλούσια σε αυτό το συστατικό, χαλάρωσε την απαίτηση ή τα όρια % των
							τροφών{capText ? ', ή αύξησε το μέγιστο αποτύπωμα' : ''}.
						</p>
						{#if recommendedFeeds.length}
							<div class="repair-suggestions" aria-label="Προτεινόμενες τροφές για την άλυτη απαίτηση">
								<strong>Δοκίμασε μία τροφή που δίνει το ζητούμενο θρεπτικό στοιχείο</strong>
								<div class="repair-list">
									{#each recommendedFeeds as feed}
										<button class="repair-feed" onclick={() => { addFeed(feed, Boolean(feed.user)); tab = 'feeds'; }}>
											<span>{feed.Title}</span>
											<small>Προσθήκη στον κατάλογο τροφών</small>
										</button>
									{/each}
								</div>
							</div>
						{/if}
					{/if}
				</div>
			{:else if optimal}
				<div class="stats" class:dim={stale}>
					<div>
						<small>Κόστος παρτίδας</small>
						<strong>{nf(optimal.cost)} €</strong>
						<small>{nf(optimal.costPerKg, 3)} €/kg · {short(solvedBatch)} kg</small>
					</div>
					<div>
						<small>Αποτύπωμα</small>
						<strong>{optimal.footprint === null ? '—' : nf(optimal.footprint, 3)}</strong>
						<small>{optimal.footprint === null ? 'λείπουν τιμές' : 'kg CO₂-eq/kg'}</small>
						{#if capValue !== null && optimal.footprint !== null}<small class="capresult"
								>Όριο {nf(capValue, 3)} · {optimal.footprint <= capValue
									? 'εντός ορίου ✓'
									: 'εκτός ορίου ✗'}</small
							>{/if}
					</div>
				</div>

				<div class="mix" class:dim={stale}>
					<MixDisc
						shares={optimal.amounts}
						label="Δίσκος σύνθεσης: {mix
							.map((m) => `${m.name} ${nf((100 * m.kg) / solvedBatch, 1)}%`)
							.join(', ')}"
					/>
					<table>
						<thead><tr><th>Τροφή</th><th>kg</th><th>%</th></tr></thead>
						<tbody>
							{#each mix as m}
								<tr
									><td><i class="sw" style="background:{m.color}"></i>{m.name}</td><td
										>{nf(m.kg)}</td
									><td>{nf((100 * m.kg) / solvedBatch, 1)}</td></tr
								>
							{/each}
						</tbody>
						<tfoot><tr><td>Σύνολο</td><td>{nf(solvedBatch)}</td><td>100</td></tr></tfoot>
					</table>
				</div>

				{#if paretoBusy}
					<p class="muted block">Υπολογισμός καμπύλης κόστους–αποτυπώματος…</p>
				{:else if pareto.length === 1}
					<p class="muted block">
						Με αυτές τις τροφές δεν υπάρχει συμβιβασμός: το φθηνότερο μείγμα έχει ήδη το μικρότερο
						αποτύπωμα. Πρόσθεσε π.χ. ψυχανθή (μπιζέλι, κουκί) για να δεις την καμπύλη.
					</p>
				{:else if pareto.length > 1}
					<div class="block">
						<div class="rhead">
							<h3>Κόστος και αποτύπωμα</h3>
							<small>Πάτα ένα σημείο</small>
						</div>
						<ParetoChart
							points={pareto}
							current={optimal.footprint === null
								? null
								: { footprint: optimal.footprint, costPerKg: optimal.costPerKg }}
							onpick={(p) => useCap(p.footprint)}
						/>
						{#if trade}<p class="muted">{trade}</p>{/if}
						<div class="links">
							<button class="link" onclick={() => useCap(null)}>Ελάχιστο κόστος</button>
							<button class="link" onclick={() => useCap(greenest.footprint)}
								>Ελάχιστο αποτύπωμα</button
							>
						</div>
					</div>
				{/if}

				<details class="block" open>
					<summary
						>Έλεγχος απαιτήσεων <span class="muted">{passed}/{optimal.checks.length} ✓</span
						></summary
					>
					<table>
						<thead><tr><th>Θρεπτικό</th><th>Στόχος</th><th>Μείγμα</th><th></th></tr></thead>
						<tbody>
							{#each optimal.checks as c}
								<tr>
									<td>{label(c.Title)} <small>{units(c.Title)}</small></td>
									<td
										>{c.type === '-'
											? `${short(c.target)}–${short(c.topValue ?? c.target)}`
											: `${OP[c.type]} ${short(c.target)}`}</td
									>
									<td>{short(c.achieved)}</td>
									<td class={c.ok ? 'b' : 'bad'}>{c.ok ? '✓' : '✗'}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</details>
				{#if optimal.warnings.length}
					<details class="block">
						<summary>Ελλιπείς τιμές <span class="muted">{optimal.warnings.length}</span></summary>
						<ul class="warnlist">
							{#each optimal.warnings as w}<li>{w}</li>{/each}
						</ul>
					</details>
				{/if}

				<div class="actions">
					{#if authState.user}<button class="ghostbtn" onclick={save} disabled={stale}
							>Αποθήκευση</button
						>{/if}
					<button class="ghostbtn" onclick={continueManually} disabled={stale}
						>Συνέχισε χειροκίνητα</button
					>
					<button class="link" onclick={() => window.print()} disabled={stale}>Εκτύπωση</button>
				</div>
				{#if optimal && !stale}
					<RationResult ration={savedState() as any} />
				{/if}
			{/if}
			<small class="muted disclaimer"
				>Υπολογιστική εκτίμηση με γραμμικό προγραμματισμό. Δεν υποκαθιστά τη γνώμη κτηνιάτρου ή
				διατροφολόγου.</small
			>
		</section>
	</div>

	<details class="reference-control print:hidden" open={showReferences} ontoggle={(e) => (showReferences = (e.currentTarget as HTMLDetailsElement).open)}>
		<summary>Πηγές και μεθοδολογία</summary>
		<References visible={showReferences} />
	</details>

	<div class="dock">
		{#if message}<div class="notice" role="status">{message}</div>{/if}
		<div class="dockrow">
			<p class="status" aria-live="polite">
				{#if busy}Υπολογισμός…
				{:else if optimal && !stale}Λύθηκε · {nf(optimal.cost)} € · {optimal.footprint === null
						? '—'
						: nf(optimal.footprint, 3)} kg CO₂-eq/kg · {passed}/{optimal.checks.length} ✓
				{:else if stale}Άλλαξαν στοιχεία · ξαναϋπολόγισε
				{:else if result && result.status !== 'optimal'}<span class="bad">Δεν βρέθηκε μείγμα</span>
				{:else}{rows.length} τροφές · {activeReqs} απαιτήσεις{/if}
			</p>
			<button class="primary" onclick={solve} disabled={busy || examLock || rows.length === 0}>
				{examLock ? 'Κλειστό στην εξέταση' : busy ? 'Υπολογισμός…' : 'Βρες το φθηνότερο μείγμα'}
			</button>
		</div>
	</div>
</div>

<style>
	.ws {
		text-align: left;
		width: min(1250px, 100%);
		margin: 0 auto;
		padding: 0 16px 120px;
		color: var(--ink);
		font: 16px/1.45 var(--sans);
		font-variant-numeric: tabular-nums;
	}
	.print-head {
		display: none;
	}
	.reference-control {
		margin: 16px 0 0;
		color: var(--muted);
		font-size: 13px;
	}
	.reference-control summary { cursor: pointer; color: var(--ink); font-weight: 650; }
	.reference-control :global(.refs) { margin-top: 12px; }
	.repair-suggestions { margin-top: 14px; padding: 14px; border: 1px solid var(--line); border-radius: 12px; background: color-mix(in srgb, var(--accent) 7%, var(--bg)); }
	.repair-suggestions > strong { display: block; color: var(--ink); margin-bottom: 10px; }
	.repair-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }
	.repair-feed { display: grid; gap: 3px; text-align: left; padding: 10px 12px; border: 1px solid var(--line); border-radius: 9px; background: var(--bg); color: var(--ink); }
	.repair-feed:hover { border-color: var(--accent); }
	.repair-feed small { color: var(--muted); }
	h1,
	h2 {
		font: 650 32px/1.15 var(--sans);
		letter-spacing: -0.022em;
	}
	h2 {
		font-size: 22px;
		letter-spacing: -0.012em;
	}
	h3 {
		font-size: 16px;
		font-weight: 600;
	}
	small,
	.muted,
	label,
	th {
		font-size: 13px;
		color: var(--muted);
		font-weight: 500;
	}
	.title {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 12px;
		flex-wrap: wrap;
		padding: 18px 0 26px;
	}
	.tleft {
		display: grid;
		gap: 14px;
	}
	.tright {
		display: flex;
		gap: 16px;
		align-items: center;
	}
	.jump {
		text-decoration: underline;
		text-underline-offset: 3px;
		display: none;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		align-items: start;
	}
	.inputs {
		padding-right: 42px;
		border-right: 1px solid var(--line);
		display: grid;
		gap: 22px;
		min-width: 0;
	}
	.result {
		padding-left: 54px;
		display: grid;
		gap: 22px;
		min-width: 0;
	}
	input,
	select,
	button {
		font: inherit;
		color: var(--ink);
		min-height: 44px;
		max-width: 100%;
		border-radius: var(--radius);
	}
	input,
	select {
		width: 100%;
		background: var(--surface);
		border: 1px solid transparent;
		border-bottom-color: var(--line);
		padding: 8px 11px;
		font-size: 16px;
	}
	input:focus,
	select:focus {
		border-color: var(--blue);
		outline: none;
	}
	input::placeholder {
		color: var(--muted);
		opacity: 0.65;
	}
	input[inputmode] {
		text-align: right;
	}
	input:disabled,
	select:disabled {
		opacity: 0.45;
	}
	button {
		background: transparent;
		border: 0;
		cursor: pointer;
	}
	button:disabled {
		opacity: 0.45;
		cursor: default;
	}
	label {
		display: grid;
		gap: 6px;
	}
	.fields {
		display: grid;
		grid-template-columns: 1fr 1.15fr 1fr 1fr;
		gap: 12px;
	}
	.note {
		font-size: 14px;
		color: var(--muted);
	}
	.tabs {
		display: flex;
		gap: 26px;
		border-bottom: 1px solid var(--line);
	}
	.tabs button {
		padding: 10px 0;
		color: var(--muted);
		font-size: 16px;
		font-weight: 600;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
		border-radius: 0;
	}
	.tabs button span {
		font-size: 14px;
		margin-left: 4px;
	}
	.tabs [aria-selected='true'] {
		color: var(--ink);
		border-bottom-color: var(--accent);
	}
	.panel {
		display: grid;
		gap: 14px;
	}
	.search {
		text-align: left !important;
	}
	.matches {
		display: grid;
		border: 1px solid var(--line);
	}
	.matches button {
		text-align: left;
		padding: 8px 12px;
		border-bottom: 1px solid var(--line);
	}
	.matches button:hover {
		background: var(--surface);
	}
	.empty,
	.lead {
		padding: 6px 0;
		max-width: 52ch;
	}
	.fhead,
	.feed {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 84px 76px 76px 84px 36px;
		gap: 8px;
		align-items: center;
	}
	.fhead {
		font-size: 13px;
		color: var(--muted);
		padding-bottom: 8px;
		border-bottom: 1px solid var(--line);
	}
	.fhead span:not(:first-child) {
		text-align: right;
	}
	.feed {
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
	}
	.feed label span {
		display: none;
	}
	.feed input {
		padding: 8px;
	}
	.fname {
		display: flex;
		align-items: center;
		gap: 9px;
		overflow-wrap: anywhere;
	}
	.sw {
		display: inline-block;
		flex: none;
		width: 9px;
		height: 9px;
		margin-right: 7px;
	}
	.fname .sw {
		margin-right: 0;
	}
	.x {
		color: var(--muted);
		font-size: 22px;
		min-width: 36px;
	}
	.x:hover {
		color: var(--red);
	}
	.cap {
		display: grid;
		gap: 8px;
		padding-top: 6px;
	}
	.caprow {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	.capin {
		width: 130px;
	}
	input[type='range'] {
		padding: 0;
		min-height: 30px;
		accent-color: var(--accent);
		background: transparent;
		border: 0;
	}
	.scale {
		display: flex;
		justify-content: space-between;
	}
	.foot {
		font-size: 12.5px;
	}
	.reqs {
		display: grid;
	}
	.req {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 132px 96px 36px;
		gap: 8px;
		align-items: center;
		padding: 6px 0;
		border-bottom: 1px solid var(--line);
	}
	.req .top {
		grid-column: 3;
	}
	.meta summary,
	.block summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		gap: 10px;
		cursor: pointer;
		font-size: 16px;
		font-weight: 600;
	}
	.meta summary::before,
	.block summary::before {
		content: '▸';
		color: var(--muted);
	}
	details[open] > summary::before {
		content: '▾';
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.meta summary {
		list-style: none;
	}
	.block summary {
		list-style: none;
	}
	.metafields {
		display: grid;
		gap: 12px;
		padding-top: 8px;
	}
	.rhead {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 12px;
		flex-wrap: wrap;
	}
	.state {
		font-size: 14px;
		color: var(--muted);
	}
	.state.ok,
	.state.warn {
		color: var(--ink);
	}
	.state.bad,
	.bad {
		color: var(--red);
	}
	.capresult {
		color: var(--blue);
	}
	.caphelp {
		max-width: 62ch;
	}

	.stats {
		display: flex;
		gap: 56px;
		flex-wrap: wrap;
	}
	.stats > div {
		display: grid;
		gap: 2px;
	}
	.stats strong {
		font: 650 36px/1.1 var(--sans);
		letter-spacing: -0.025em;
	}
	.dim {
		opacity: 0.45;
	}
	.mix {
		display: grid;
		grid-template-columns: 200px minmax(0, 1fr);
		gap: 24px;
		align-items: center;
	}
	table {
		border-collapse: collapse;
		width: 100%;
		font-size: 15px;
	}
	th,
	td {
		text-align: right;
		padding: 6px 4px;
		border-bottom: 1px solid var(--line);
	}
	th:first-child,
	td:first-child {
		text-align: left;
		padding-left: 0;
	}
	td:not(:first-child) {
		white-space: nowrap;
	}
	tfoot td {
		border: 0;
		font-weight: 600;
	}
	.block {
		border-top: 1px solid var(--line);
		padding-top: 18px;
		display: grid;
		gap: 12px;
	}
	.links,
	.actions {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}
	.actions {
		justify-content: flex-start;
	}
	.link {
		padding: 0;
		font-weight: 600;
		text-decoration: underline;
		text-decoration-color: var(--line);
		text-underline-offset: 3px;
	}
	.link:hover:not(:disabled) {
		text-decoration-color: currentColor;
	}
	.ghostbtn {
		border: 1px solid var(--muted);
		padding: 8px 16px;
	}
	.ghostbtn:hover:not(:disabled) {
		border-color: var(--ink);
	}
	.error {
		border-left: 3px solid var(--red);
		padding: 4px 0 4px 16px;
		color: var(--red);
		display: grid;
		gap: 8px;
	}
	.error ul,
	.warnlist {
		padding-left: 18px;
		list-style: disc;
	}
	.warnlist {
		font-size: 13px;
		color: var(--muted);
		max-height: 160px;
		overflow: auto;
	}
	.disclaimer {
		font-size: 12.5px;
	}
	.dock {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 30;
		padding: 12px max(16px, calc((100vw - 1250px) / 2 + 16px))
			max(12px, env(safe-area-inset-bottom));
		background: var(--card-2);
		border-top: 1px solid var(--line);
	}
	.dockrow {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
	}
	.status {
		font-size: 16px;
	}
	.notice {
		color: var(--ink);
		font-size: 14px;
		padding-bottom: 8px;
	}
	.primary {
		background: var(--accent);
		color: var(--accent-ink);
		font-weight: 600;
		min-height: 52px;
		padding: 0 56px;
		font-size: 16px;
	}
	.primary:hover:not(:disabled) {
		filter: brightness(1.07);
	}
	.primary:active:not(:disabled) {
		transform: translateY(1px);
	}

	@media (max-width: 940px) {
		.grid {
			grid-template-columns: 1fr;
		}
		.inputs {
			padding: 0 0 28px;
			border-right: 0;
		}
		.result {
			padding: 28px 0 0;
			border-top: 1px solid var(--line);
		}
		.jump {
			display: inline;
		}
	}
	@media (max-width: 600px) {
		.ws {
			padding: 0 16px 150px;
		}
		h1 {
			font-size: 26px;
		}
		h2 {
			font-size: 20px;
		}
		.fields {
			grid-template-columns: 1fr 1fr;
		}
		.fhead {
			display: none;
		}
		.feed {
			grid-template-columns: repeat(4, minmax(0, 1fr)) 36px;
			gap: 6px 8px;
			padding: 12px 0;
		}
		.feed .fname {
			grid-column: 1 / 5;
		}
		.feed label {
			grid-row: 2;
		}
		.feed label span {
			display: block;
			font-size: 12px;
			text-align: right;
		}
		.req {
			grid-template-columns: minmax(0, 1fr) 116px 80px 32px;
		}
		.stats {
			gap: 28px;
		}
		.stats strong {
			font-size: 30px;
		}
		.mix {
			grid-template-columns: 1fr;
		}
		.mix :global(canvas) {
			margin: 0 auto;
		}
		.dockrow {
			display: grid;
			gap: 8px;
		}
		.status {
			font-size: 13px;
			text-align: center;
		}
		.primary {
			width: 100%;
			padding: 0;
		}
	}

	.suggestions {
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 12px;
		display: grid;
		gap: 10px;
		background: color-mix(in srgb, var(--card-2) 70%, transparent);
	}
	.feed-tools {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
		padding: 10px 12px;
		border: 1px solid var(--line);
		background: var(--card-2);
	}
	.feed-tools strong {
		margin-right: auto;
		font-size: 13px;
	}
	.feed-tools .ghostbtn {
		min-height: 34px;
		padding: 5px 10px;
	}
	.feed-detail {
		display: inline-block;
		margin-left: 6px;
		vertical-align: middle;
		position: relative;
	}
	.feed-detail summary {
		list-style: none;
		cursor: pointer;
		color: var(--blue);
	}
	.feed-detail summary::-webkit-details-marker {
		display: none;
	}
	.feed-detail svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
	}
	.feed-detail small {
		display: block;
		position: absolute;
		z-index: 2;
		left: 0;
		top: 22px;
		width: 260px;
		padding: 9px;
		border: 1px solid var(--line);
		background: var(--surface);
		color: var(--ink);
		box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
	}
	.recommendations {
		border: 1px solid var(--line);
		padding: 12px;
		display: grid;
		gap: 8px;
		background: var(--card-2);
	}
	.recommendations small {
		color: var(--muted);
	}
	.recommendations > div {
		display: flex;
		flex-wrap: wrap;
		gap: 7px;
	}
	.recommend {
		min-height: 36px;
		border: 1px solid var(--line);
		padding: 5px 9px;
		color: var(--ink);
		background: var(--surface);
	}
	.recommend span {
		color: var(--accent);
		margin-left: 5px;
	}
	.suggestion-head {
		display: flex;
		justify-content: space-between;
		gap: 10px;
		align-items: baseline;
	}
	.suggestion {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		gap: 10px;
		align-items: center;
		border-top: 1px solid var(--line);
		padding-top: 10px;
	}
	.suggestion p {
		margin: 2px 0;
		font-size: 13px;
		color: var(--muted);
	}
	.suggestion small {
		font-size: 11px;
	}
	.hint {
		width: 20px;
		height: 20px;
		display: grid;
		place-items: center;
		border: 1px solid var(--blue);
		border-radius: 50%;
		color: var(--blue);
		font-weight: 700;
	}
	.accept {
		border: 1px solid var(--blue);
		color: var(--blue);
		padding: 6px 9px;
		min-height: 36px;
		font-size: 13px;
	}
	.dismiss {
		min-height: 32px;
		font-size: 20px;
		color: var(--muted);
	}
	.requirement-actions {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
		align-items: center;
	}
	.requirement-actions select {
		max-width: 280px;
	}

	@media print {
		.print-head {
			display: block;
			border-bottom: 1px solid #999;
			padding: 0 0 10px;
			margin-bottom: 16px;
		}
		.print-head h1 {
			font-size: 24px;
			margin: 0;
			color: #111;
		}
		.print-head p {
			margin: 4px 0 0;
			color: #444;
		}
		.reference-control {
			display: none !important;
		}
		.inputs,
		.dock,
		.actions,
		.links,
		.tright {
			display: none !important;
		}
		.grid {
			display: block;
		}
		.result {
			padding: 0;
		}
	}
</style>
