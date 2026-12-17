import { describe, expect, it, vi, beforeEach } from 'vitest';
import { buildFingerprint, fetchWithFingerprintCache, clearApiFingerprintCache } from '../../src/utils/apiCache.js';

describe('Global Shell - API caching / fingerprint rule', () => {
  beforeEach(() => {
    clearApiFingerprintCache();
  });

  it('SCENARIO 1: no change -> no re-hit (cached result reused)', async () => {
    const api = vi.fn(async () => ({ ok: true, data: 'analysis' }));

    // Step 1 (China + fileA) -> Step 2 -> Step 3 : first call
    const fp = buildFingerprint({ market: 'China', datasetHash: 'fileA', filters: { dateRange: 'all' } });
    const r1 = await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fp, fetcher: api });
    expect(r1.hit).toBe(false);
    expect(api).toHaveBeenCalledTimes(1);

    // Step 3 -> Back to Step 2 (no change) -> Step 3 again
    const r2 = await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fp, fetcher: api });
    const r3 = await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fp, fetcher: api });

    expect(api).toHaveBeenCalledTimes(1); // still 1
    expect(r2.hit).toBe(true);
    expect(r3.hit).toBe(true);
    expect(r2.data).toEqual(r1.data);
  });

  it('SCENARIO 2: market change -> re-hit', async () => {
    const api = vi.fn(async ({ market }) => ({ market }));
    const fpChina = buildFingerprint({ market: 'China', datasetHash: 'fileA', filters: null });
    const fpChile = buildFingerprint({ market: 'Chile', datasetHash: 'fileA', filters: null });

    await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fpChina, fetcher: () => api({ market: 'China' }) });
    await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fpChile, fetcher: () => api({ market: 'Chile' }) });

    expect(api).toHaveBeenCalledTimes(2);
  });

  it('SCENARIO 2: dataset change -> re-hit', async () => {
    const api = vi.fn(async ({ datasetHash }) => ({ datasetHash }));
    const fpA = buildFingerprint({ market: 'China', datasetHash: 'fileA', filters: null });
    const fpB = buildFingerprint({ market: 'China', datasetHash: 'fileB', filters: null });

    await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fpA, fetcher: () => api({ datasetHash: 'fileA' }) });
    await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fpB, fetcher: () => api({ datasetHash: 'fileB' }) });

    expect(api).toHaveBeenCalledTimes(2);
  });

  it('SCENARIO 2: filters change -> re-hit', async () => {
    const api = vi.fn(async (filters) => ({ filters }));
    const fp1 = buildFingerprint({ market: 'China', datasetHash: 'fileA', filters: { dateRange: '7d' } });
    const fp2 = buildFingerprint({ market: 'China', datasetHash: 'fileA', filters: { dateRange: '30d' } });

    await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fp1, fetcher: () => api({ dateRange: '7d' }) });
    await fetchWithFingerprintCache({ key: 'analyze', fingerprint: fp2, fetcher: () => api({ dateRange: '30d' }) });

    expect(api).toHaveBeenCalledTimes(2);
  });
});
