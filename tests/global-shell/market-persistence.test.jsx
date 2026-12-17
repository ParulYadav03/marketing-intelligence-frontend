// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';

vi.mock('../../src/services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    analyzeFile: vi.fn(async () => ({ kpis: { total_spend: 100, total_revenue: 200 }, channel_breakdown: [] })),
    askQuestion: vi.fn(async () => ({ answer: 'ok' })),
    getAnalysisHistory: vi.fn(async () => ({ analyses: [] })),
    getRecommendations: vi.fn(async () => ({ recommendations: [], summary: {} })),
    getSampleInsights: vi.fn(async () => ({ kpis: { total_spend: 100, total_revenue: 200 }, channel_breakdown: [] })),
    generateMarketIcpProfile: vi.fn(async () => ({ icp: null })),
    getRecommendationStatuses: vi.fn(async () => ({ statuses: [] })),
  };
});

vi.mock('../../src/services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

vi.mock('../../src/services/supabaseDb', () => ({
  getLatestAnalysisFromDb: vi.fn(async () => null),
  saveAnalysisToDb: vi.fn(async () => ({})),
}));

const MARKETS = ['China', 'United Kingdom (London)', 'Chile', 'United States'];

describe('Global Shell - Market persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    // seed an analysis so step 2/3 are accessible when locking rules exist
    localStorage.setItem('lastAnalysis:demo-user', JSON.stringify({
      client_analysis_id: 'a1',
      market: 'China',
      kpis: { total_spend: 100, total_revenue: 200, roi: 2 },
      channel_breakdown: [{ channel: 'Google', spend: 100, revenue: 200 }],
    }));
    window.history.pushState({}, '', '/upload');
  });
  afterEach(() => {
    cleanup();
  });

  it.each(MARKETS)('keeps %s selected across Step 1 -> Step 2 -> Step 3', async (market) => {
    render(<App />);

    const marketSelect = await screen.findByLabelText('Target Market');
    fireEvent.change(marketSelect, { target: { value: market } });
    expect(screen.getAllByText(market).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: '2. Performance & Ask AI' }));
    expect((await screen.findByLabelText('Target Market')).value).toBe(market);

    fireEvent.click(screen.getByRole('button', { name: '3. Strategic Recommendations' }));
    expect((await screen.findByLabelText('Target Market')).value).toBe(market);
  });
});
