/**
 * Lightweight Stale-While-Revalidate (SWR) cache with in-flight deduplication
 * and sessionStorage persistence.
 *
 * Cache lifetimes are aligned to the 15-minute GitHub Actions sync schedule:
 * - freshMs (3 min): serve from cache with zero network requests.
 * - maxAgeMs (15 min): serve stale cache immediately and refresh in background.
 */

interface CacheEntry<T> {
  data: T;
  ts: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

export const DEFAULT_FRESH_MS = 3 * 60 * 1000; // 3 minutes
export const DEFAULT_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes (matches collector cron)

export function readSwrCache<T>(key: string, maxAgeMs = DEFAULT_MAX_AGE_MS): { data: T; ts: number; isStale: boolean } | null {
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem && Date.now() - mem.ts <= maxAgeMs) {
    return { data: mem.data, ts: mem.ts, isStale: Date.now() - mem.ts > DEFAULT_FRESH_MS };
  }

  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.ts !== 'number' || parsed.data === undefined) return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    memoryCache.set(key, parsed);
    return { data: parsed.data, ts: parsed.ts, isStale: Date.now() - parsed.ts > DEFAULT_FRESH_MS };
  } catch {
    return null;
  }
}

export function writeSwrCache<T>(key: string, data: T): void {
  const entry: CacheEntry<T> = { data, ts: Date.now() };
  memoryCache.set(key, entry);
  try {
    sessionStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Ignore sessionStorage quota errors; in-memory cache still works
  }
}

export async function dedupedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: { force?: boolean; freshMs?: number; maxAgeMs?: number } = {}
): Promise<T> {
  const { force = false, freshMs = DEFAULT_FRESH_MS, maxAgeMs = DEFAULT_MAX_AGE_MS } = options;

  if (!force) {
    const cached = readSwrCache<T>(key, maxAgeMs);
    if (cached && Date.now() - cached.ts <= freshMs) {
      return cached.data;
    }
  }

  const existing = inflightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const promise = fetcher()
    .then(result => {
      writeSwrCache(key, result);
      return result;
    })
    .finally(() => {
      inflightRequests.delete(key);
    });

  inflightRequests.set(key, promise);
  return promise;
}

export function prefetchSwr<T>(key: string, fetcher: () => Promise<T>): void {
  const cached = readSwrCache<T>(key, DEFAULT_MAX_AGE_MS);
  if (cached && !cached.isStale) return;
  dedupedFetch(key, fetcher).catch(() => {});
}
