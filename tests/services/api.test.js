import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get, post, deleteRequest } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  deleteRequest: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({ get, post, delete: deleteRequest })),
  },
}));

import {
  askQuestion,
  checkAiHealth,
  deleteAnalysis,
  generateMarketIcpProfile,
  getRecommendations,
} from '../../src/services/api';

describe('askQuestion API contract', () => {
  beforeEach(() => {
    get.mockReset();
    get.mockResolvedValue({ data: { status: 'ok', ai_available: true } });
    post.mockReset();
    post.mockResolvedValue({ data: { answer: 'Campaign performance summary.' } });
    deleteRequest.mockReset();
    deleteRequest.mockResolvedValue({ data: { success: true } });
  });

  it('checks backend AI readiness with a bounded timeout', async () => {
    await expect(checkAiHealth()).resolves.toEqual({ status: 'ok', ai_available: true });

    expect(get).toHaveBeenCalledWith('/health', { timeout: 5000 });
  });

  it('sends analysis under the backend-supported field name', async () => {
    const analysis = {
      success: true,
      kpis: { total_spend: 100, total_revenue: 200 },
      channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 200 }],
    };

    await askQuestion('How did Search perform?', {
      market: 'Chile',
      analysis,
      history: [],
    });

    const [url, requestBody, config] = post.mock.calls[0];
    expect(url).toBe('/api/ask');
    expect(JSON.parse(requestBody)).toEqual({
      question: 'How did Search perform?',
      market: 'Chile',
      analysis,
      history: [],
    });
    expect(JSON.parse(requestBody)).not.toHaveProperty('context');
    expect(config.headers['Content-Type']).toBe('application/json');
    expect(config.timeout).toBe(90000);
    expect(config).not.toHaveProperty('signal');
  });

  it('forwards a caller-supplied signal and preserves cancellation errors', async () => {
    const controller = new AbortController();
    const canceled = new Error('canceled');
    canceled.name = 'CanceledError';
    canceled.code = 'ERR_CANCELED';
    post.mockRejectedValueOnce(canceled);

    await expect(askQuestion('Compare these markets', {
      market: 'China vs United Kingdom (London)',
      analysis: {},
      signal: controller.signal,
    })).rejects.toMatchObject({
      name: 'AbortError',
      code: 'ERR_CANCELED',
    });

    const [, , config] = post.mock.calls[0];
    expect(config.signal).toBe(controller.signal);
  });

  it('surfaces an HTTP 502 ask failure as a normal retryable request error', async () => {
    post.mockRejectedValueOnce({
      message: 'Request failed with status code 502',
      response: {
        status: 502,
        data: {
          error: 'AI service temporarily unavailable',
          retryable: true,
          reason: 'llm_provider_error',
        },
      },
    });

    await expect(askQuestion('Compare these markets', {
      market: 'China vs Chile',
      analysis: {},
    })).rejects.toThrow('AI service temporarily unavailable');
  });

  it('deletes a saved analysis through the backend endpoint', async () => {
    await deleteAnalysis('analysis-123', 'demo-user');

    expect(deleteRequest).toHaveBeenCalledWith('/api/analyses/analysis-123', {
      params: { user_id: 'demo-user' },
    });
  });

  it('sends the selected market with recommendation generation', async () => {
    const analysis = { channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 200 }] };
    await getRecommendations(analysis, null, 'Chile');

    expect(post).toHaveBeenCalledWith(
      '/api/recommendations',
      JSON.stringify({ insights: analysis, market: 'Chile' }),
      { headers: { 'Content-Type': 'application/json' } },
    );
  });

  it('calls the existing market ICP endpoint with the selected market and analysis', async () => {
    const analysis = {
      kpis: { total_spend: 100, total_revenue: 250 },
      channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 250 }],
    };

    await generateMarketIcpProfile({ analysis, market: 'Chile' });

    expect(post).toHaveBeenCalledWith(
      '/api/recommendations/icp',
      JSON.stringify({ market: 'Chile', analysis }),
      { headers: { 'Content-Type': 'application/json' } },
    );
  });
});
