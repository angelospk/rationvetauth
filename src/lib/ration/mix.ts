import { pb } from '#lib/pocketbase.svelte.ts';
import type { Feed, State } from '#lib/stores/types.ts';

export interface ConvertMixOptions {
	feeds: Feed[];
	userFeeds: Feed[];
	onWarning?: (message: string) => void;
	/** Guard against cyclic mix references. */
	visited?: Set<string>;
}

type MixEntry = { feed: Feed; share: number };

const isSafeId = (id: unknown): id is string =>
	typeof id === 'string' && /^[a-zA-Z0-9_-]+$/.test(id);

function shareOf(item: Feed, ration: State): number {
	if (ration.tableState?.ratios) {
		const raw = item.ratio ?? 0;
		return raw > 1 ? raw / 100 : raw;
	}
	return ration.totalWeight > 0 ? (item.weight ?? 0) / ration.totalWeight : 0;
}

/**
 * Resolve a saved ration mix into a single composite Feed without mutating
 * any input feed record or array.
 */
export async function convertRationMixtoFeed(
	ration: State,
	options: ConvertMixOptions
): Promise<Feed> {
	const { feeds, userFeeds, onWarning } = options;
	const visited = new Set(options.visited);
	if (ration.id) visited.add(ration.id);

	const selfeeds = ration.tableState?.selfeeds ?? [];
	const selectedMixFeeds: MixEntry[] = [];

	// Public feeds
	const publicFeeds = selfeeds.filter((x) => x.public);
	for (const item of publicFeeds) {
		const feedItem = feeds.find((feed) => feed.Title === item.Title);
		if (feedItem) {
			selectedMixFeeds.push({ feed: feedItem, share: shareOf(item, ration) });
		} else {
			console.log(`Δε βρέθηκε η τροφή ${item.Title} στη βάση δεδομένων.`);
			onWarning?.(`Δε βρέθηκε η τροφή ${item.Title} στη βάση δεδομένων.`);
		}
	}

	// User feeds: local lookup first, fetch missing safely in parallel
	const uFeedsRead = selfeeds.filter((x) => !x.public && !x.mix);
	const foods2Fetch: Feed[] = [];
	for (const item of uFeedsRead) {
		const feedItem = userFeeds.find((feed) => feed.id === item.id);
		if (feedItem) {
			selectedMixFeeds.push({ feed: feedItem, share: shareOf(item, ration) });
		} else if (isSafeId(item.id)) {
			foods2Fetch.push(item);
		} else {
			onWarning?.('Δε βρέθηκε μια τροφή στη βάση δεδομένων.');
		}
	}

	if (foods2Fetch.length > 0) {
		const fetched = await Promise.all(
			foods2Fetch.map(async (item) => {
				try {
					const record = await pb.collection('feeds').getOne<Feed>(item.id);
					return { feed: record, share: shareOf(item, ration) } as MixEntry;
				} catch (error) {
					console.log('error fetching feed', item.id, error);
					onWarning?.('Δε βρέθηκε μια τροφή στη βάση δεδομένων.');
					return null;
				}
			})
		);
		for (const entry of fetched) {
			if (entry) selectedMixFeeds.push(entry);
		}
	}

	// Nested mix feeds (awaited in parallel)
	const mixFeeds = selfeeds.filter((x) => !x.public && x.mix);
	if (mixFeeds.length > 0) {
		const resolvedMixes = await Promise.all(
			mixFeeds.map(async (item) => {
				if (!isSafeId(item.id) || visited.has(item.id)) return null;
				try {
					const rationMix = await pb.collection('rations').getOne<State>(item.id);
					const userFeedItem = await convertRationMixtoFeed(rationMix, {
						feeds,
						userFeeds,
						onWarning,
						visited
					});
					return { feed: userFeedItem, share: shareOf(item, ration) } as MixEntry;
				} catch (error) {
					console.log('Δε βρέθηκε το σιτηρέσιο στη βάση δεδομένων.', error);
					onWarning?.('Δε βρέθηκε ένα σιτηρέσιο στη βάση δεδομένων.');
					return null;
				}
			})
		);
		for (const entry of resolvedMixes) {
			if (entry) selectedMixFeeds.push(entry);
		}
	}

	// Shallow copy — never mutate feeds[0] in place.
	const template: Feed = feeds[0] ? { ...feeds[0] } : ({} as Feed);
	for (const key of Object.keys(template)) {
		if (typeof template[key] === 'number') {
			(template as Record<string, any>)[key] = 0;
		}
	}

	for (const { feed: item, share } of selectedMixFeeds) {
		for (const key of Object.keys(template)) {
			if (typeof template[key] === 'number' && key !== 'weight' && key !== 'ratio') {
				const value = item[key];
				if (typeof value === 'number' && Number.isFinite(value)) {
					(template as Record<string, any>)[key] += value * share;
				}
			}
		}
	}

	template.Title = ration.rationName;
	template.weight = ration.totalWeight;
	template.ratio = 0;
	template.id = ration.id;
	template.mix = true;
	return template;
}
