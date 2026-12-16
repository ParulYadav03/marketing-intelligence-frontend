import { beforeEach, describe, expect, it, vi } from 'vitest';

const { post, deleteRequest } = vi.hoisted(() => ({
  post: vi.fn(),
  deleteRequest: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({ post, delete: deleteRequest })),
  },
}));

import { askQuestion, deleteAnalysis } from '../../src/services/api';

describe('askQuestion API contract', () => {
  beforeEach(() => {
    post.mockReset();
    post.mockResolvedValue({ data: { answer: 'Campaign performance summary.' } });
    deleteRequest.mockReset();
    deleteRequest.mockResolvedValue({ data: { success: true } });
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
  });

  it('deletes a saved analysis through the backend endpoint', async () => {
    await deleteAnalysis('analysis-123', 'demo-user');

    expect(deleteRequest).toHaveBeenCalledWith('/api/analyses/analysis-123', {
      params: { user_id: 'demo-user' },
    });
  });
});
