import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerPocketBase } from '#lib/server/pocketbase.ts';

const CACHE_CONTROL = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';
let cached: unknown[] | null = null;
let cachedAt = 0;

export const GET: RequestHandler = async () => {
	if (cached && Date.now() - cachedAt < 300_000) return json({ items: cached }, { headers: { 'Cache-Control': CACHE_CONTROL } });
	try {
		const pb = createServerPocketBase();
		const items = await pb.collection('feedPrices').getFullList({
			filter: 'active = true',
			expand: 'feed',
			sort: '-observedAt',
			requestKey: null
		});
		cached = items;
		cachedAt = Date.now();
		return json({ items }, { headers: { 'Cache-Control': CACHE_CONTROL } });
	} catch {
		// The app remains usable before the production collection is created.
		return json({ items: [] }, { headers: { 'Cache-Control': CACHE_CONTROL } });
	}
};
