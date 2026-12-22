import type { RequestEvent } from '@sveltejs/kit';

const WINDOW_MS = 60_000;
const MAX_IP_ATTEMPTS = 10;
const MAX_IDENTITY_ATTEMPTS = 6;
const MAX_ENTRIES = 2_000;

type Entry = { count: number; resetAt: number; touchedAt: number };

// NOTE: Process-local Map with bounded LRU eviction provides per-instance protection.
// For multi-instance serverless deployments, back this with a distributed store (e.g. Redis/KV).
const entries = new Map<string, Entry>();

function evictOldEntries(now: number) {
	for (const [key, entry] of entries) {
		if (entry.resetAt <= now) entries.delete(key);
	}
	while (entries.size >= MAX_ENTRIES) {
		const oldest = entries.keys().next().value as string | undefined;
		if (!oldest) break;
		entries.delete(oldest);
	}
}

function consumeBucket(key: string, limit: number, now: number): boolean {
	let entry = entries.get(key);
	if (!entry || entry.resetAt <= now) {
		evictOldEntries(now);
		entry = { count: 0, resetAt: now + WINDOW_MS, touchedAt: now };
		entries.set(key, entry);
	}
	entry.count += 1;
	entry.touchedAt = now;
	// Reinsert to keep insertion order aligned with least-recently-used eviction.
	entries.delete(key);
	entries.set(key, entry);
	return entry.count <= limit;
}

function extractClientIp(event: Pick<RequestEvent, 'getClientAddress' | 'request'>): string | null {
	// Prefer verified platform headers over spoofable generic X-Forwarded-For when available.
	const platformIp =
		event.request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ||
		event.request.headers.get('cf-connecting-ip')?.trim() ||
		event.request.headers.get('x-real-ip')?.trim();
	if (platformIp) return platformIp;
	try {
		const addr = event.getClientAddress()?.trim();
		return addr || null;
	} catch {
		return null;
	}
}

/**
 * Returns true when the auth request may continue.
 * Applies both an IP bucket and (when provided) a normalized identity bucket so
 * header rotation cannot bypass per-account throttling.
 */
export function checkAuthRateLimit(
	event: Pick<RequestEvent, 'getClientAddress' | 'request'>,
	identityKey?: string | null
): boolean {
	const now = Date.now();
	const ip = extractClientIp(event);
	const normalizedIdentity = identityKey?.trim().toLowerCase();

	if (!ip && !normalizedIdentity) return false;
	if (ip && !consumeBucket(`ip:${ip}`, MAX_IP_ATTEMPTS, now)) return false;
	if (normalizedIdentity && !consumeBucket(`id:${normalizedIdentity}`, MAX_IDENTITY_ATTEMPTS, now)) {
		return false;
	}
	return true;
}
