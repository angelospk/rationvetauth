<script lang="ts">
	import { popup } from '@skeletonlabs/skeleton';
	import type { PopupSettings } from '@skeletonlabs/skeleton';
	import { SlideToggle } from '@skeletonlabs/skeleton';
	import { authState, pb } from '$lib/pocketbase.svelte';
	import type { Feed, TableState, Column, State } from './stores/types';
	import { onMount } from 'svelte';
	import { getToastStore } from '@skeletonlabs/skeleton';
	import type { ToastSettings } from '@skeletonlabs/skeleton';
	import { formatNumber } from './greekfuncts';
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
		ration = $bindable({totalWeight:0, producerName:"",rationName:"" ,tableState:{selfeeds: [], extraCols: [] }}),
		requirements = {},
		metrics = [],
		feeds = [],
		userFeeds = []
	} = $props();

	let tableOptions = $state({
		displayUnits: { label: 'Εμφάνιση Μονάδων', visible: true },
		displayPercentage: { label: 'Εμφάνιση Ποσοστού', visible: !linear },
		displayDMPercentage: { label: 'Εμφάνιση Ποσοστού ανά ΞΟ', visible: false },
		ratios: { label: 'Βάρη < > Αναλογίες', visible: linear }
	});

	// Sync ratiosSelected with tableOptions.ratios.visible
	$effect(() => {
		tableOptions.ratios.visible = ratiosSelected;
	});
	$effect(() => {
		ratiosSelected = tableOptions.ratios.visible;
	});

	let certain = linear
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
		: ['Title', 'weight', 'DryMatter', 'Fat', 'CrudeFiber', 'CrudeProtein'];


	let sum = $state({});
	let totalRatio = $state({});

	// Calculation effect
	$effect(() => {
		let emptySum = {};
		let emptyRatio = {};
		let tmp = feeds[0] || {};
		if (tmp.length == 0) {
			certain.forEach((x) => {
				emptySum[x] = 0;
			});
		} else {
			for (let f in tmp) {
				if (typeof tmp[f] != 'string') {
					emptySum[f] = 0;
				}
			}
		}
		emptyRatio = { ...emptySum };

		let currentSum = { ...emptySum };
		let currentTotalRatio = { ...emptyRatio };

		if (selected.length > 0) {
			for (let i = 0; i < selected.length; i++) {
				let feedRatio = selected[i].ratio || 0;

				currentSum.weight += selected[i].weight;
				currentTotalRatio.weight += feedRatio;
				// Loop through each metric in the sum object
				for (let m in currentSum) {
					if (m != 'weight') {
						if (selected[i].hasOwnProperty(m)) {
							// Modify the sum with weighted values
							currentSum[m] += selected[i].weight ? selected[i].weight * selected[i][m] : 0;

							// Calculate the totalRatio with weighted values
							currentTotalRatio[m] += (feedRatio * selected[i][m]) / 100;
						} else {
							selected[i][m] = 0;
						}
					}
				}
			}
			ration.totalWeight=currentSum.weight;
		}
		sum = currentSum;
		totalRatio = currentTotalRatio;
	});

	async function convertRationMixtoFeed(ration: State): Promise<Feed> {
		let selectedMixFeeds: Feed[] = [];
		let publicFeeds: Feed[] = ration.tableState.selfeeds.filter((x) => x.public);
		publicFeeds.forEach((item) => {
			const feedItem = feeds.find((feed) => feed.Title === item.Title);
			if (feedItem) {
				feedItem.ratio = ration.tableState.ratios?item.ratio:item.weight||0/ration.totalWeight;
				selectedMixFeeds.push(feedItem);
			} else {
				//no public food found
				console.log(`Δε βρέθηκε η τροφή ${item.Title} στη βάση δεδομένων.`);
				te.message = `Δε βρέθηκε η τροφή ${item.Title} στη βάση δεδομένων.`;
				te.background = 'bg-error-400';
				toastStore.trigger(te);
			}
		});
		let foods2Fetch: string[] = [];
		let uFeedsRead: Feed[] = ration.tableState.selfeeds.filter((x) => !x.public && !x.mix);
		uFeedsRead.forEach((item) => {
			const feedItem = userFeeds.find((feed) => feed.id === item.id);
			if (feedItem) {
				feedItem.ratio =ration.tableState.ratios?item.ratio:item.weight||0/ration.totalWeight;
				selectedMixFeeds.push(feedItem);
			} else {
				if (item.id) foods2Fetch.push(item.id);
			}
		});
		let fetchedFeeds;
		if (foods2Fetch.length > 0) {
			try {
				fetchedFeeds = await pb.collection('feeds').getList(1, 50, {
					filter: `id=('${foods2Fetch.join("'||id='")}')`
				});
				console.log('fetched feeds', fetchedFeeds);
			} catch (error) {
				console.log('error fetching feeds', error);
			}
		}
		if (fetchedFeeds && fetchedFeeds.items.length > 0 && uFeedsRead && uFeedsRead.length > 0) {
			fetchedFeeds.items.forEach((item) => {
				const found=uFeedsRead.find((x) => x.id == item.id)
				if (found){
				found.ratio = ration.tableState.ratios?item.ratio||0:item.weight||0/ration.totalWeight;
				selectedMixFeeds.push(item);
			}
			});
		}
		let mixFeeds: Feed[] = ration.tableState.selfeeds.filter((x) => !x.public && x.mix);
		mixFeeds.forEach(async (item) => {
			try {
				const rationMix: State = await pb.collection('rations').getOne(item.id);
				const userFeedItem = await convertRationMixtoFeed(rationMix);
				userFeedItem.ratio = ration.tableState.ratios?item.ratio||0:item.weight||0/ration.totalWeight;
				// might need to update feed weights or ratios here
				selectedMixFeeds.push(userFeedItem);
			} catch (error) {
				console.log("Δε βρέθηκε το σιτηρέσιο στη βάση δεδομένων.", error);
				te.message = 'Δε βρέθηκε ένα σιτηρέσιο στη βάση δεδομένων.';
				te.background = 'bg-error-400';
				toastStore.trigger(te);
			}

		});
		 
		// create a feed item
		let feed=feeds[0]
		for (let x in feed){
			if (typeof feed[x]=="number") feed[x]=0;
		}

		selectedMixFeeds.forEach((item) => {
			for (let x in feed){
				if (typeof feed[x]=="number" && x!="weight" && x!="ratio") {
					const r=item.ratio>1?item.ratio/100:item.ratio;
					feed[x]+=item[x]*r
}
			}
		});
		feed.Title = ration.rationName;
		feed.weight = ration.totalWeight;
		feed.ratio = 0;
		feed.id=ration.id;
		feed.mix=true;
		return feed;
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
	}
	async function readState(tableState: TableState) {
		// Iterate through the given stateTable
		for (const item of tableState.selfeeds) {
			console.log('here', item, feeds, userFeeds);
			if (!item.mix) {
				if (item.id ) {

					// If the item has an "id" and "weight", then find the matching item in userFeeds
					let userFeedItem = userFeeds.find((feed) => feed.id === item.id);
					// If not found in userFeeds, fetch from pocketbase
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
					// If the item is found (either in userFeeds or in pocketbase), push to the result
					if (userFeedItem) {
						selected.push({
							...userFeedItem, // Spread all properties of the userFeedItem
							weight: tableState.ratios?item.ratio||0*ration.totalWeight:item.weight // Override with the weight from the stateTable
						});	
					}
				} else if (item.Title ) {

					// If the item has a "Title" and "weight", then find the matching item in feeds
					const feedItem = feeds.find((feed) => feed.Title === item.Title);

					if (feedItem) {
						selected.push({
							...feedItem, // Spread all properties of the feedItem
							weight: tableState.ratios?item.ratio||0*ration.totalWeight:item.weight // Override with the weight from the stateTable
						});
					}
				}
			} else {
				//feed is mix. So then, load the mix and add it to the selected
				let mixItem:State;
				try {
					mixItem = await pb.collection('rations').getOne(item.id||"");
					let foodMix=await convertRationMixtoFeed(mixItem);
					console.log(foodMix)
					selected.push({
						...foodMix, // Spread all properties of the feedItem
						weight: item.weight // Override with the weight from the stateTable
					});
				} catch (error) {
					te.message="Δεν μπόρεσε να φορτωθεί ένα μείγμα"
					te.background="bg-red-500"
					toastStore.trigger(te);
					console.log(error)
				}
			}
		}
		if (tableState.extraCols && tableState.extraCols.length > 0) {
			certain.push(...tableState.extraCols);
		}
		columns = metrics.filter((x) => certain.includes(x.Title));
		return { selected, columns };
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
	<button aria-label="Add Feed" class="shadow-xl rounded-full my-3 stroke-red-500 fill-red-500" use:popup={popupClick}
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
    aria-label="Table Options"
		class="btn-sm rounded-full my-3 optbtn"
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
	<ol>
		<li>
			<SlideToggle
				name="slider-large"
				active="bg-primary-500"
				size="sm"
				bind:checked={tableOptions.ratios.visible}
			>
				{tableOptions.ratios.label}</SlideToggle
			>
		</li>
		<li>
			<SlideToggle
				name="slider-large"
				active="bg-primary-500"
				size="sm"
				bind:checked={tableOptions.displayUnits.visible}
			>
				{tableOptions.displayUnits.label}</SlideToggle
			>
		</li>
		<li>
			<SlideToggle
				name="slider-large"
				active="bg-primary-500"
				size="sm"
				bind:checked={tableOptions.displayPercentage.visible}
			>
				{tableOptions.displayPercentage.label}</SlideToggle
			>
		</li>
		<li>
			<SlideToggle
				name="slider-large"
				active="bg-primary-500"
				size="sm"
				bind:checked={tableOptions.displayDMPercentage.visible}
			>
				{tableOptions.displayDMPercentage.label}</SlideToggle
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

<div class="overflow-x-auto rounded-md">
	<table
		in:blur={{ amount:3, duration: 300 }}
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
								if (tableOptions.ratios.visible) {
									formatWeights();
								} else {
									formatRatios();
								}
								tableOptions.ratios.visible = !tableOptions.ratios.visible;
							}}
						>
							<button>
								{#if tableOptions.ratios.visible}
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
							{#if tableOptions.ratios.visible}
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
				<tr in:fly={{x:350, duration:200}} class="">
					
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
							{#if tableOptions.ratios.visible}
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
						{:else}
							{#if tableOptions.ratios.visible}
								<p>{feed.ratio}</p>
							{:else}
								<p>{feed.weight}</p>
							{/if}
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
								<td  class="font-bold">{formatNumber((100 * sum[column.Title]) / sum.DryMatter)}</td>
							{:else}
								<td></td>
							{/if}
						{/if}
					{/each}
				</tr>
			{/if}
			{#if tableOptions.ratios.visible}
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
	@media print {
		th,
		td {
			border: 1px solid black;
			color: black;
			background: white;
		}
	}
</style>
