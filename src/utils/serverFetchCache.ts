//src/utils/serverFetchCache.ts
//Caché en memoria del proceso Node.js para respuestas GET públicas de WordPress
type CacheEntry = {
    expiresAt: number;
    value: unknown;
};
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();
export async function fetchJsonCached<T>(url: string, ttlMs: number,): Promise<T> {
    const now = Date.now();
    const cached = cache.get(url);
    if (cached && cached.expiresAt > now) {
        return cached.value as T;
    }
    //Evita que solicitudes simultáneas a la misma URL hagan varios fetch
    const pending = inFlight.get(url);
    if (pending) return (await pending) as T;
    const request = (async (): Promise<T> => {
        const response = await fetch(url, {
            headers: {Accept: 'application/json'},
        });
        if (!response.ok) {
            throw new Error(`WordPress API respondió ${response.status} para ${url}`);
        }
        const data = (await response.json()) as T;
        cache.set(url, {value: data, expiresAt: Date.now() + ttlMs});
        return data;
    })();
    inFlight.set(url, request);
    try {
        return await request;
    } finally {
        inFlight.delete(url)
    }
}