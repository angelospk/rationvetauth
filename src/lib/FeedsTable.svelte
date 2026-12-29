<script lang="ts">
	import { popup } from '@skeletonlabs/skeleton';
	import type { PopupSettings } from '@skeletonlabs/skeleton';
	import { authState, pb } from '#lib/pocketbase.svelte.ts';
	import type { Feed, TableState, Column, State } from './stores/types';
	import { onMount } from 'svelte';
	import { getToastStore } from '@skeletonlabs/skeleton';
	import type { ToastSettings } from '@skeletonlabs/skeleton';
	import { formatNumber } from './greekfuncts';
	import { convertRationMixtoFeed } from './ration/mix';
	import { blur, fade, fly, slide } from 'svelte/transition';
	const toastStore = getToastStore();
	let te: ToastSettings = {
		message:
			'Προσοχή! Μια τροφή δεν μπόρεσε να φορτωθεί, καθώς έχει διαγραφτεί από τον δημιουργό της.',
		timeout: 5000,
		background: 'bg-red-500'
	};
	const popupClick: PopupSettings = {
		event: 'hover',
		target: 'popupClick',
		placement: 'top'
	};
	const optionsClick: PopupSettings = {
		event: 'click',
		target: 'optionsClick',
		placement: 'top'
	};

	let {
		linear = false,
		ratiosSelected = $bindable(false),
		edit = false,
		selected = $bindable([]),
		columns = $bindable([]),
		totalWeight = $bindable(100),
		ration = $bindable({
			totalWeight: 0,
			producerName: '',
			rationName: '',
			tableState: { selfeeds: [], extraCols: [] }
		}),
		requirements = {},
		metrics = [],
		feeds = [],
		userFeeds = []
	} = $props();

	let tableOptions = $state({
		displayUnits: { label: 'Εμφάνιση Μονάδων', visible: true },
		displayPercentage: { label: 'Εμφάνιση Ποσοστού', visible: false },
		displayDMPercentage: { label: 'Εμφάνιση Ποσοστού ανά ΞΟ', visible: false }
	});
	$effect(() => {
		tableOptions.displayPercentage.visible = !linear;
	});

	let certain = $derived(
		linear
			? [
					'Title',
					'weight',
					'DryMatter',
					'Fat',
					'CrudeFiber',
					'CrudeProtein',
					'Ash',
					'Calcium',
					'Phosphorus'
				]
			: ['Title', 'weight', 'DryMatter', 'Fat', 'CrudeFiber', 'CrudeProtein']
	);

	let totals = $derived.by(() => {
		const emptySum: Record<string, number> = {};
		const tmp = feeds[0];
		if (!tmp || Object.keys(tmp).length === 0) {
			for (const x of certain) {
				if (x !== 'Title') emptySum[x] = 0;
			}
		} else {
			for (const f in tmp) {
				if (typeof tmp[f] !== 'string') {
					emptySum[f] = 0;
				}
			}
		}
		emptySum.weight ??= 0;

		const currentSum: Record<string, number> = { ...emptySum };
		const currentTotalRatio: Record<string, number> = { ...emptySum };

		for (let i = 0; i < selected.length; i++) {
			const feed = selected[i];
			const feedWeight = Number(feed.weight) || 0;
			const feedRatio = Number(feed.ratio) || 0;
			currentSum.weight += feedWeight;
			currentTotalRatio.weight += feedRatio;
			for (const m in currentSum) {
				if (m === 'weight') continue;
				const val = Number(feed[m]);
				if (Number.isFinite(val)) {
					currentSum[m] += feedWeight * val;
					currentTotalRatio[m] += (feedRatio * val) / 100;
				}
			}
		}
		return { sum: currentSum, totalRatio: currentTotalRatio };
	});
	let sum = $derived(totals.sum);
	let totalRatio = $derived(totals.totalRatio);

	function warnMix(message: string) {
		te.message = message;
		te.background = 'bg-error-400';
		toastStore.trigger(te);
	}
	function formatWeights() {
		for (let i = 0; i < selected.length; i++) {
			selected[i].weight = (selected[i].ratio * totalWeight) / 100;
		}
	}
	function formatRatios() {
		for (let i = 0; i < selected.length; i++) {
			selected[i].ratio = (selected[i].weight / sum.weight) * 100;
		}
		totalWeight = sum.weight;
		ration.totalWeight = sum.weight;
	}
	async function readState(tableState: TableState) {
		const resolved = await Promise.all(
			tableState.selfeeds.map(async (item) => {
				if (!item.mix) {
					if (item.id) {
						let userFeedItem = userFeeds.find((feed) => feed.id === item.id);
						if (!userFeedItem) {
							try {
								userFeedItem = await pb.collection('feeds').getOne(item.id, {
									expand: 'user'
								});
							} catch (error) {
								toastStore.trigger(te);
								console.log(error);
							}
						}
						if (userFeedItem) {
							return {
								...userFeedItem,
								weight: tableState.ratios ? (item.ratio || 0) * ration.totalWeight : item.weight
							};
						}
					} else if (item.Title) {
						const feedItem = feeds.find((feed) => feed.Title === item.Title);
						if (feedItem) {
							return {
								...feedItem,
								weight: tableState.ratios ? (item.ratio || 0) * ration.totalWeight : item.weight
							};
						}
					}
					return null;
				}
				try {
					const mixItem: State = await pb.collection('rations').getOne(item.id || '');
					const foodMix = await convertRationMixtoFeed(mixItem, {
						feeds,
						userFeeds,
						onWarning: warnMix
					});
					return {
						...foodMix,
						weight: item.weight
					};
				} catch (error) {
					te.message = 'Δεν μπόρεσε να φορτωθεί ένα μείγμα';
					te.background = 'bg-red-500';
					toastStore.trigger(te);
					console.log(error);
					return null;
				}
			})
		);
		const nextSelected = resolved.filter((x): x is Feed => x !== null);
		const colSet = new Set(certain);
		if (tableState.extraCols && tableState.extraCols.length > 0) {
			for (const col of tableState.extraCols) colSet.add(col);
		}
		const nextColumns = metrics.filter((x) => colSet.has(x.Title));
		return { selected: nextSelected, columns: nextColumns };
	}

	onMount(() => {
		// Only a passed-in ration fills the table. Without one (EditableTable binds selected and
		// columns itself), writing the empty default here would wipe a state loaded by the parent.
		if (!ration.tableState?.selfeeds?.length) return;
		readState(ration.tableState).then((r) => {
			columns = r.columns;
			selected = r.selected;
		});
	});
</script>

<!-- Table for feedstuff entry -->
<div class="tbtns flex space-x-5 md:space-x-10 justify-center print:hidden">
	<button
		aria-label="Βοήθεια για τον πίνακα"
		class="table-tool shadow-xl rounded-full my-3 stroke-red-500 fill-red-500"
		use:popup={popupClick}
		><svg
			class="w-8 h-8 stroke-current"
			aria-hidden="true"
			xmlns="http://www.w3.org/2000/svg"
			fill="none"
			viewBox="0 0 20 20"
		>
			<path
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-width="1.5"
				d="M7.529 7.988a2.502 2.502 0 0 1 5 .191A2.441 2.441 0 0 1 10 10.582V12m-.01 3.008H10M19 10a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
			/>
		</svg></button
	>
	<button
		aria-label="Ρυθμίσεις πίνακα"
		class="table-tool btn-sm rounded-full my-3 optbtn"
		use:popup={optionsClick}
		><svg
			class="w-6 h-6 stroke-current"
			aria-hidden="true"
			xmlns="http://www.w3.org/2000/svg"
			fill="none"
			viewBox="0 0 20 20"
		>
			<path
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-width="2"
				d="M4 12.25V1m0 11.25a2.25 2.25 0 0 0 0 4.5m0-4.5a2.25 2.25 0 0 1 0 4.5M4 19v-2.25m6-13.5V1m0 2.25a2.25 2.25 0 0 0 0 4.5m0-4.5a2.25 2.25 0 0 1 0 4.5M10 19V7.75m6 4.5V1m0 11.25a2.25 2.25 0 1 0 0 4.5 2.25 2.25 0 0 0 0-4.5ZM16 19v-2"
			/>
		</svg></button
	>
</div>
<div class="card p-4 variant-filled-secondary z-10" data-popup="optionsClick">
	<div class="table-options-heading"><strong>Ρυθμίσεις πίνακα</strong></div>
	<p class="table-options-help">
		Διάλεξε τι θα φαίνεται στον πίνακα. Οι αλλαγές εφαρμόζονται αμέσως.
	</p>
	<ol>
		<li>
			<label class="toggle-row"
				><input type="checkbox" bind:checked={ratiosSelected} /><span
					><strong>Τρόπος ποσότητας</strong><small>Εναλλαγή μεταξύ κιλών και αναλογιών</small></span
				></label
			>
		</li>
		<li>
			<label class="toggle-row"
				><input type="checkbox" bind:checked={tableOptions.displayUnits.visible} /><span
					><strong>Μονάδες</strong><small>Εμφάνιση kg, % και μονάδων θρεπτικών</small></span
				></label
			>
		</li>
		<li>
			<label class="toggle-row"
				><input type="checkbox" bind:checked={tableOptions.displayPercentage.visible} /><span
					><strong>Ποσοστό</strong><small>Εμφάνιση ποσοστού θρεπτικών στο σύνολο</small></span
				></label
			>
		</li>
		<li>
			<label class="toggle-row"
				><input type="checkbox" bind:checked={tableOptions.displayDMPercentage.visible} /><span
					><strong>Ποσοστό ανά ΞΟ</strong><small>Εμφάνιση ποσοστού ανά ξηρά ουσία</small></span
				></label
			>
		</li>
	</ol>
	<div class="arrow bg-gradient-to-l from-transparent to-blue-400"></div>
</div>
<button
	class="card p-4 variant-filled-secondary z-10"
	data-popup="popupClick"
	onclick={(e) => e.preventDefault()}
>
	<p class="underline">Διατροφικά στοιχεία πίνακα:</p>
	<ul>
		<li>ΞΟ = Ξηρά Ουσία</li>
		<li>ΟΛΟ = Ολικές Λιπαρές Ουσίες</li>
		<li>ΟΚ = Ολικές Κυταρρίνες</li>
		<li>Ca = Ασβέστιο</li>
		<li>P = Φωσφόρος</li>
		<li>ΟΑΟ = Ολικές Αζωτούχες Ουσίες</li>
	</ul>
	<p class="text-xs my-2">
		Στη γραμμή "Σύνολο" οι μονάδες εκτός τη στήλης "Βάρος" είναι g ή kcal αντίστοιχα.
	</p>
	<div class="arrow bg-gradient-to-l from-transparent to-blue-400"></div>
</button>

<div class="overflow-x-auto rounded-md ration-table-wrap" class:wide={columns.length > 8}>
	<table
		in:blur={{ amount: 3, duration: 300 }}
		class="rtable w-full"
		title={authState.user
			? 'Πίνακας Σιτηρεσίου'
			: 'Συνδέσου για να τον επεξεργαστείς και να τον αποθηκεύσεις!'}
	>
		<!-- Table headers -->
		<thead>
			{#if requirements.hasOwnProperty('ΚΤ')}
				<tr>
					<th colspan="5">ΚΤ: {requirements.ΚΤ || ''} g/μέρα</th>
				</tr>
			{/if}
			<tr>
				{#if linear}
					<th class="text-primary w-min">Τιμή</th>
				{/if}
				{#each columns as column}
					{#if column.Title == 'weight'}
						<th
							class="text-primary w-min hover:cursor-pointer"
							onclick={() => {
								if (ratiosSelected) {
									formatWeights();
								} else {
									formatRatios();
								}
								ratiosSelected = !ratiosSelected;
							}}
						>
							<button>
								{#if ratiosSelected}
									Αναλογία
								{:else}
									Βάρος
								{/if}
							</button></th
						>
					{:else}
						<th class="text-primary w-min">{column.gr}</th>
					{/if}
				{/each}
			</tr>
			{#if tableOptions.displayUnits.visible}
				<tr>
					{#if linear}
						<td class="w-min">€/kg</td>
					{/if}
					{#each columns as column}
						{#if column.Title == 'Title'}
							<td class="w-min">Μονάδες</td>
						{:else if column.Title == 'weight'}
							{#if ratiosSelected}
								<td>%</td>
							{:else}
								<td>kg</td>
							{/if}
						{:else if column.units !== undefined}
							<td>{column.units}</td>
						{:else}
							<td></td>
						{/if}
					{/each}
				</tr>
			{/if}
		</thead>

		<!-- Table body -->
		<tbody>
			{#each selected as feed, i}
				<tr in:fly={{ x: 350, duration: 200 }} class="">
					{#if linear}
						<td>
							<input type="number" bind:value={feed.price} step="0.5" min="0" />
						</td>
					{/if}
					<td>
						<span class="w-min">{feed.Title}</span>
					</td>
					<td
						>{#if edit}
							{#if ratiosSelected}
								<div class="flex justify-between">
									<div class={totalRatio.weight != 100 ? 'mx-auto' : 'mx-auto'}>
										<input
											type="number"
											bind:value={feed.ratio}
											step="5"
											min="0"
											onchange={formatWeights}
										/>
									</div>
									<button
										aria-label="Increase Ratio"
										class={totalRatio.weight != 100 ? 'block hover:cursor-pointer' : 'hidden'}
										onclick={() => {
											feed.ratio += 100 - totalRatio.weight;
										}}
									>
										<svg
											class="w-6 h-6"
											aria-hidden="true"
											xmlns="http://www.w3.org/2000/svg"
											fill="currentColor"
											viewBox="0 0 22 21"
										>
											<path
												d="M12.356 5.435 1.938 16.384a.5.5 0 0 0 .018.707l2.9 2.757a.5.5 0 0 0 .706-.018L15.978 8.882l-3.622-3.447Zm7.681-.819a.5.5 0 0 0-.018-.706l-2.9-2.757a.5.5 0 0 0-.707.017l-2.68 2.817 3.622 3.446 2.683-2.817Zm-2.89 12.233-1 .025-.024-1a1 1 0 1 0-2 .05l.025 1-1 .024a1 1 0 0 0 .05 2l1-.025.025 1a1 1 0 1 0 2-.05l-.025-1 1-.024a1 1 0 1 0-.05-2h-.001ZM2.953 9.2l.025 1a1 1 0 1 0 2-.05l-.025-1 1-.025a1 1 0 1 0-.05-2l-1 .025-.025-1a1 1 0 0 0-2 .049l.025 1-1 .025a1 1 0 0 0 .05 2l1-.024Zm15.07 2.626-2 .05.05 1.999 2-.05-.05-1.999ZM11.752.978l-2 .05.05 2 2-.05-.05-2Zm-2.95 2.075-2 .05.05 1.999 2-.05-.05-2ZM5.753 1.127l-1.999.05.05 2 1.999-.05-.05-2Zm15.194 7.625-2 .05.05 2 2-.05-.05-2Zm.125 4.998-2 .05.05 2 2-.05-.05-2Z"
											/>
										</svg>
									</button>
								</div>
							{:else}
								<input
									type="number"
									bind:value={feed.weight}
									step="1"
									min="0"
									onchange={formatRatios}
								/>
							{/if}
						{:else if ratiosSelected}
							<p>{feed.ratio}</p>
						{:else}
							<p>{feed.weight}</p>
						{/if}</td
					>

					{#each columns as column}
						{#if column.Title != 'Title' && column.Title != 'weight'}
							<td>
								<p>{formatNumber(feed[column.Title])}</p>
							</td>
						{/if}
					{/each}
				</tr>
			{/each}
		</tbody>
		<tfoot>
			{#if tableOptions.displayPercentage.visible}
				<tr>
					{#if linear}
						<td class=" w-min text-sm"></td>
					{/if}
					<td class=" w-min text-sm">Ποσοστό</td>
					<td></td>
					{#each columns as column}
						{#if column.Title != 'Title' && column.Title != 'weight'}
							{#if column.units == 'g/kg'}
								<td class="font-bold">{formatNumber(sum[column.Title] / sum['weight'] / 10)}</td>
							{:else}
								<td></td>
							{/if}
						{/if}
					{/each}
				</tr>
			{/if}
			{#if tableOptions.displayDMPercentage.visible}
				<tr>
					{#if linear}
						<td class=" w-min text-sm"></td>
					{/if}
					<td class=" w-min text-sm">Ποσοστό / ΞΟ </td>
					<td></td>
					{#each columns as column}
						{#if column.Title != 'Title' && column.Title != 'weight'}
							{#if column.units == 'g/kg'}
								<td class="font-bold">{formatNumber((100 * sum[column.Title]) / sum.DryMatter)}</td>
							{:else}
								<td></td>
							{/if}
						{/if}
					{/each}
				</tr>
			{/if}
			{#if ratiosSelected}
				<tr>
					{#if linear}
						<td class=" w-min"></td>
					{/if}
					<td class=" w-min">Σύνολο</td>

					{#each columns as column}
						{#if column.Title != 'Title'}
							<td class="font-bold {totalRatio.weight > 100 ? 'text-red-600' : ''}"
								>{formatNumber(totalRatio[column.Title])}</td
							>
						{/if}
					{/each}
				</tr>
				<tr>
					{#if linear}
						<td class=" w-min">{formatNumber(sum.price) || ''}</td>
					{/if}
					<td class=" w-min">Σύνολο (βάρος)</td>

					{#each columns as column}
						{#if column.Title == 'weight'}
							<td
								><input
									type="number"
									onchange={formatWeights}
									min="0"
									step="10"
									bind:value={totalWeight}
								/>(kg)</td
							>
						{:else if column.Title != 'Title'}
							<td class="font-bold">{formatNumber(totalWeight * totalRatio[column.Title])}</td>
						{/if}
					{/each}
				</tr>
			{:else}
				<tr>
					{#if linear}
						{#key selected}
							<td class=" w-min">{formatNumber(sum.price) || ''}</td>
						{/key}
					{/if}
					<td class=" w-min">Σύνολο</td>

					{#each columns as column}
						{#if column.Title != 'Title'}
							<td class="font-bold">{formatNumber(sum[column.Title])}</td>
						{/if}
					{/each}
				</tr>
			{/if}

			{#if Object.keys(requirements).length > 0}
				<tr>
					<td></td>
					{#each columns as column}
						{#if column.Title == 'Title'}
							<td class=" w-min">Απαιτήσεις</td>
						{:else if requirements.hasOwnProperty(column.Title)}
							<td class="font-bold">{requirements[column.Title]}</td>
						{:else}
							<td></td>
						{/if}
					{/each}
				</tr>
			{/if}
		</tfoot>
	</table>
</div>
<div class="secondary" style="margin-top: 5px;">
	<br />
</div>

<style lang="postcss">
	/* The ration table follows the theme tokens (app.postcss) in light and dark mode. */
	.tbtns,
	.optbtn {
		color: var(--ink);
	}
	.optbtn {
		border: 1px solid var(--line);
	}
	.table-options-heading {
		color: var(--ink);
		font-size: 15px;
		font-weight: 700;
		margin-bottom: 4px;
	}
	.table-options-help {
		color: var(--muted);
		font-size: 12px;
		margin: 0 0 8px;
		max-width: 28rem;
	}

	.toggle-row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		color: var(--ink);
		cursor: pointer;
	}
	.toggle-row input {
		width: 18px;
		height: 18px;
		min-height: 18px;
		margin-top: 2px;
		accent-color: var(--accent);
		flex: none;
	}
	.toggle-row span {
		display: grid;
		gap: 2px;
	}
	.toggle-row strong {
		color: var(--ink);
		font-size: 14px;
		font-weight: 650;
	}
	.toggle-row small {
		color: var(--muted);
		font-size: 12px;
		line-height: 1.3;
	}

	:global([data-popup='optionsClick']),
	:global([data-popup='popupClick']) {
		background: var(--surface) !important;
		color: var(--ink) !important;
		border: 1px solid var(--line);
	}
	:global([data-popup='optionsClick'] *),
	:global([data-popup='popupClick'] *) {
		color: var(--ink) !important;
	}
	:global([data-popup='optionsClick'] .table-options-help) {
		color: var(--muted) !important;
	}

	[data-popup='optionsClick'] ol {
		display: grid;
		gap: 8px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.rtable {
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	th,
	td {
		border: 1px solid var(--line);
		padding: 5px 8px;
		color: var(--ink);
		background: var(--surface);
	}
	th {
		background: var(--card-2);
		font-weight: 600;
	}
	thead tr:last-child td {
		color: var(--muted);
		font-size: 13px;
	}
	tfoot td {
		background: var(--card-2);
		font-weight: 600;
	}
	tbody tr:hover td {
		background: var(--card-2);
	}
	input[type='number'] {
		width: 4.5rem;
		background: transparent;
		color: var(--ink);
		border: 0;
		border-bottom: 1px solid var(--line);
		text-align: right;
	}
	input[type='number']:focus {
		outline: none;
		border-bottom-color: var(--blue);
	}

	.ration-table-wrap.wide {
		overflow-x: auto;
	}
	@media print {
		.ration-table-wrap.wide {
			overflow: visible;
		}
		.ration-table-wrap.wide .rtable {
			table-layout: auto;
			font-size: 9px;
		}
	}

	@media print {
		th,
		td {
			border: 1px solid black;
			color: black;
			background: white;
		}
	}
</style>
