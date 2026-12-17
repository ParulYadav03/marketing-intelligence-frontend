const cache = new Map();

function stableStringify(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',')}}`;
}

export function buildFingerprint({ market = '', datasetHash = '', filters = null } = {}) {
  return stableStringify({ market: String(market || ''), datasetHash: String(datasetHash || ''), filters: filters ?? null });
}

export async function fetchWithFingerprintCache({ key, fingerprint, fetcher, cacheStore = cache }) {
  const cacheKey = `${key}::${fingerprint}`;
  if (cacheStore.has(cacheKey)) {
    return { data: cacheStore.get(cacheKey), hit: true, fingerprint };
  }
  const data = await fetcher();
  cacheStore.set(cacheKey, data);
  return { data, hit: false, fingerprint };
}

export function clearApiFingerprintCache(cacheStore = cache) {
  cacheStore.clear();
}

export function getCacheStore() {
  return cache;
}
