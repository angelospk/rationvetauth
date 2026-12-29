<script lang="ts">
	import FeedsTable from './FeedsTable.svelte';

	import TableEditButtons from './TableEditButtons.svelte';

	import { normalizeGreek } from './greekfuncts';
	import { convertRationMixtoFeed } from './ration/mix';
	import { type AutocompleteOption } from '@skeletonlabs/skeleton';
	import { appState } from '#lib/stores/data.svelte.ts';
	import { authState, pb } from '#lib/pocketbase.svelte.ts';
	import type {
		AnimalReqs,
		Column,
		Feed,
		State,
		TableState
	} from '#lib/stores/types.ts';
	import TablePlaceHolder from '#lib/TablePlaceHolder.svelte';
	import { getModalStore, getToastStore } from '@skeletonlabs/skeleton';
	import { type ToastSettings } from '@skeletonlabs/skeleton';
	import { onMount } from 'svelte';

	import type { Snapshot } from '../routes/$types';

	let {
		rationName = $bindable(''),
		producerName = $bindable(''),
		linear = false,
		requirementsString = $bindable({} as Record<string, any>),
		requirements = { reqs: [], fractions: {} },
		stage2Read = {
			rationName: '',
			producerName: '',
			totalWeight: 0,
			tableState: { selfeeds: [], extraCols: [] }
		},
		test = $bindable(false),
		currentState = $bindable({
			rationName: '',
			producerName: '',
			totalWeight: 0,
			tableState: { selfeeds: [], extraCols: [] }
		}),
		ratiosSelected = $bindable(false)
	} = $props();

	export const snapshot: Snapshot = {
		capture: () => currentState,
		restore: (value) => (currentState = value)
	};
	const toastStore = getToastStore();
	let te: ToastSettings = {
		message: 'Δεν μπόρεσε να φορτωθεί μια τροφή (ήταν τροφή κάποιου χρήστη).',
		timeout: 3000
	};

	let totalWeight = $state(100);

	let solved = $state(false);
	let certain = $derived(!linear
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
			: ['Title', 'weight', 'DryMatter', 'Fat', 'CrudeFiber', 'CrudeProtein']);

	let inputmlist = $state<string[]>([]);

	$effect(() => {
		if (Object.keys(requirementsString).length > 0) {
			const c = appState.metrics.map((x) => x.Title);
			let newList = [];
			const reqs = requirementsString as Record<string, any>;
			for (let key in reqs) {
				if (c.includes(key) && !certain.includes(key)) {
					newList.push(key);
				}
			}
			inputmlist = newList; //Reassignment triggers reactivity
		}
	});

	// let ratiosSelected = $state(false); // received as prop
	let inputChipList = $state<string[]>([]);
	let inputChipListUser = $state<string[]>([]);

	let columns = $derived(appState.metrics.filter((x) => certain.includes(x.Title) || inputmlist.includes(x.Title)));

	let selected = $derived([
			...appState.feeds.filter((x) => inputChipList.includes(x.Title ?? '')),
			...appState.userFeeds.filter((x) => inputChipListUser.includes(x.Title ?? ''))
	]);


	let publicFeedIds = $derived(new Set(appState.feeds.map((x) => x.id)));
	let userFeedIds = $derived(new Set(appState.userFeeds.map((x) => x.id)));
	let waitingtoLoadState = true;
	let loadStateError = $state(false);

	let minimalSelected = $derived(!ratiosSelected
		? selected.map((item) => {
				if (item.user) {
					return {
						id: item.id,
						weight: item.weight,
						public: false,
						mix: item.mix || false,
						price: item.price,
						footprint: (item as Feed & { footprint?: number | null }).footprint
					};
				} else {
					return {
						Title: item.Title,
						weight: item.weight,
						public: true,
						price: item.price,
						footprint: (item as Feed & { footprint?: number | null }).footprint
					};
				}
		  })
		: selected.map((item) => {
				if (!publicFeedIds.has(item.id)) {
					if (userFeedIds.has(item.id))
						return {
							id: item.id,
							ratio: item.ratio,
							public: false,
							mix: false,
							price: item.price,
							footprint: (item as Feed & { footprint?: number | null }).footprint
						};
					else return { id: item.id, ratio: item.ratio, mix: true, public: false };
				} else {
					return {
						Title: item.Title,
						ratio: item.ratio,
						public: true,
						price: item.price,
						footprint: (item as Feed & { footprint?: number | null }).footprint
					};
				}
		  }));

	$effect(() => {
		// Keep the saved rows intact while they are being resolved. Without this
		// guard, the empty initial selection can overwrite the saved table.
		if (waitingtoLoadState) return;
		currentState = {
			rationName: rationName,
			producerName: producerName,
			totalWeight: totalWeight,
			tableState: { selfeeds: minimalSelected, extraCols: inputmlist, ratios: ratiosSelected }
		};
	});

	function warnMix(message: string) {
		te.message = message;
		te.background = 'bg-error-400';
		toastStore.trigger(te);
	}

	async function readState(tableState: TableState) {
		const resolved = await Promise.all(
			tableState.selfeeds.map(async (item) => {
				if (item.id) {
					let userFeedItem: Feed | undefined = appState.userFeeds.find((feed) => feed.id === item.id);
					let itemIsByUser = true;
					if (!userFeedItem) {
						itemIsByUser = false;
						try {
							userFeedItem = await pb.collection('feeds').getOne(item.id, {
								expand: 'user'
							});
						} catch (err) {
							if (item.mix) {
								try {
									const rationMix: State = await pb.collection('rations').getOne(item.id);
									userFeedItem = await convertRationMixtoFeed(rationMix, {
										feeds: appState.feeds,
										userFeeds: appState.userFeeds,
										onWarning: warnMix
									});
								} catch (error) {
									warnMix('Δε βρέθηκε το σιτηρέσιο στη βάση δεδομένων.');
								}
							} else {
								console.log(err);
								toastStore.trigger(te);
							}
						}
						itemIsByUser = Boolean(
							userFeedItem?.user && authState.user?.id && userFeedItem.user === authState.user.id
						);
					}
					if (userFeedItem && userFeedItem.Title) {
						return {
							kind: 'id' as const,
							item,
							feed: ({
								...userFeedItem,
								price: item.price ?? userFeedItem.price,
								footprint: (item as Feed & { footprint?: number | null }).footprint
							} as Feed),
							itemIsByUser
						};
					}
				} else if (item.Title) {
					const feedItem = appState.feeds.find((feed) => feed.Title === item.Title);
					if (feedItem) {
						return {
							kind: 'title' as const,
							item,
							feed: {
								...feedItem,
								weight: item.weight,
								price: item.price ?? feedItem.price,
								footprint: (item as Feed & { footprint?: number | null }).footprint
							}
						};
					}
				}
				return null;
			})
		);

		const newPublicFeeds: Feed[] = [];
		const nextPublicIds = new Set(appState.feeds.map((x) => x.id));
		const nextUserFeeds = [...appState.userFeeds];
		const nextPublicFeeds = [...appState.feeds];
		let userFeedsChanged = false;
		let publicFeedsChanged = false;
		const nextChipList = [...inputChipList];
		const nextChipListUser = [...inputChipListUser];

		for (const entry of resolved) {
			if (!entry) continue;
			if (entry.kind === 'id') {
				const { feed: rawFeed, item, itemIsByUser } = entry;
				const userFeedItem: Feed = { ...rawFeed, weight: item.weight };
				if (!authState.user || !itemIsByUser) {
					if (!nextPublicIds.has(userFeedItem.id)) {
						nextPublicIds.add(userFeedItem.id);
						newPublicFeeds.push(userFeedItem);
					}
					if (userFeedItem.Title && !nextChipList.includes(userFeedItem.Title)) {
						nextChipList.push(userFeedItem.Title);
					}
				} else {
					const idx = nextUserFeeds.findIndex((f) => f.id === userFeedItem.id);
					if (idx !== -1) {
						nextUserFeeds[idx] = userFeedItem;
						userFeedsChanged = true;
					} else if (authState.user?.id === userFeedItem.user) {
						nextUserFeeds.push(userFeedItem);
						userFeedsChanged = true;
					}
					if (userFeedItem.Title && !nextChipListUser.includes(userFeedItem.Title)) {
						nextChipListUser.push(userFeedItem.Title);
					}
				}
			} else {
				const idx = nextPublicFeeds.findIndex((f) => f.Title === entry.feed.Title);
				if (idx !== -1) {
					nextPublicFeeds[idx] = { ...entry.feed, weight: entry.item.weight };
					publicFeedsChanged = true;
				}
				if (entry.item.Title) nextChipList.push(entry.item.Title);
			}
		}

		if (userFeedsChanged) {
			appState.userFeeds = nextUserFeeds;
		}
		if (publicFeedsChanged || newPublicFeeds.length > 0) {
			appState.feeds = [...nextPublicFeeds, ...newPublicFeeds];
		}

		const nextMlist =
			tableState.extraCols && tableState.extraCols.length > 0
				? [...inputmlist, ...tableState.extraCols]
				: inputmlist;

		return {
			inputChipListUser: nextChipListUser,
			inputChipList: nextChipList,
			inputmlist: nextMlist
		};
	}

	$effect(() => {
		// Public data and the user's feeds load independently. Do not mark the
		// ration as loaded while the public catalogue is still empty.
		if (appState.loadedTables && appState.feeds.length > 0 && appState.metrics.length > 0 && waitingtoLoadState) {
			let t = stage2Read?.tableState;
			producerName = stage2Read?.producerName ?? "";
			rationName = stage2Read?.rationName ?? "";
			if (stage2Read?.totalWeight > 0) totalWeight = stage2Read.totalWeight;
			if (t) {
				readState(t).then((r) => {
					inputChipList = r.inputChipList;
					inputChipListUser = r.inputChipListUser;
					inputmlist = r.inputmlist;
					waitingtoLoadState = false;
				}).catch(() => {
					loadStateError = true;
				});
			} else waitingtoLoadState = false;
		}
	});

	let autocompleteOptions = $derived(appState.feeds.map((feed) => ({
		label: feed.Title || "",
		value: feed.Title || "",
		keywords: feed.keywords
			? feed.keywords.split(', ').concat(normalizeGreek(feed.Title || ""))
			: normalizeGreek(feed.Title || "")
	})) as AutocompleteOption<string, unknown>[]);

	let metricsAutocomplete = $derived(appState.metrics
		.filter((x) => !certain.includes(x.Title))
		.map((x) => ({
			label: x.labelgr || "",
			value: x.Title,
			keywords: normalizeGreek(x.labelgr || "")
		})) as AutocompleteOption<string, unknown>[]);

	let userFoodAutocomplete = $derived(appState.userFeeds.map((x) => ({
		label: x.Title || "",
		value: x.Title || "",
		keywords: normalizeGreek(x.Title || "")
	})) as AutocompleteOption<string, unknown>[]);

</script>

{#if appState.feeds.length > 0 && appState.metrics.length > 0}
	<!-- selected={selected} columns={columns} -->
	{#key solved}
		<FeedsTable
			bind:selected
			bind:columns
			userFeeds={appState.userFeeds}
			feeds={appState.feeds}
			metrics={appState.metrics}
			edit={true}
			bind:totalWeight
			{linear}
				requirements={requirementsString}
			bind:ratiosSelected
		/>
	{/key}
{:else}
	<TablePlaceHolder />
{/if}

{#if loadStateError}
	<p class="load-error" role="alert">Μία ή περισσότερες τροφές του σιτηρεσίου δεν είναι πλέον διαθέσιμες.</p>
{/if}

<TableEditButtons
	currentUser={authState.user}
	bind:inputChipList
	bind:inputChipListUser
	bind:inputmlist
		autocompleteOptions={autocompleteOptions}
		metricsAutocomplete={metricsAutocomplete}
		userFoodAutocomplete={userFoodAutocomplete}
/>
