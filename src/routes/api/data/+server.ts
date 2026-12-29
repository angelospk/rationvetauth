import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createServerPocketBase } from '#lib/server/pocketbase.ts';

const CACHE_CONTROL = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';
let cachedData: { pub: unknown; orologies: unknown } | null = null;
let cacheTime = 0;
let inFlight: Promise<{ pub: unknown; orologies: unknown }> | null = null;

async function fetchData() {
	const pb = createServerPocketBase();
	const [pub, orologies] = await Promise.all([
		pb.collection('publicFeeds').getFullList({ requestKey: null }),
		pb.collection('orologies').getFullList({ requestKey: null })
	]);
	return { pub, orologies };
}

export const GET: RequestHandler = async () => {
	const now = Date.now();
	if (cachedData && now - cacheTime < 300_000) {
		return new Response(JSON.stringify({ cached: true, success: true, d: cachedData }), {
			headers: { 'Content-Type': 'application/json', 'Cache-Control': CACHE_CONTROL }
		});
	}
	try {
		if (!inFlight) {
			inFlight = fetchData()
				.then((data) => {
					cachedData = data;
					cacheTime = Date.now();
					return data;
				})
				.finally(() => {
					inFlight = null;
				});
		}
		const data = await inFlight;
		return new Response(JSON.stringify({ cached: false, success: true, d: data }), {
			headers: { 'Content-Type': 'application/json', 'Cache-Control': CACHE_CONTROL }
		});
	} catch {
		return json(
			{ success: false },
			{ status: 502, headers: { 'Cache-Control': CACHE_CONTROL } }
		);
	}
};
