// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { getRecommendations } from '../../src/services/api';

vi.mock('../../src/services/api', () => ({
  analyzeFile: vi.fn(),
  askQuestion: vi.fn(),
  getAnalysisHistory: vi.fn(async () => ({ analyses: [] })),
  getRecommendations: vi.fn(async () => ({
    recommendations: [
      {
        id: 'rec-1',
        title: 'Scale Search',
        channel: 'Google',
        priority: 'High',
        effort: 'Medium',
        spend: 100,
        revenue: 200,
        roi: 100,
        action: 'Increase Search budget.',
      },
    ],
    summary: { high_count: 1, estimated_impact: 'Positive' },
  })),
  getSampleInsights: vi.fn(),
}));

vi.mock('../../src/services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

vi.mock('../../src/services/supabaseDb', () => ({
  getLatestAnalysisFromDb: vi.fn(() => new Promise(() => {})),
  saveAnalysisToDb: vi.fn(),
}));

describe('App recommendation session state', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'lastAnalysis:demo-user',
      JSON.stringify({
        client_analysis_id: 'analysis-session',
        kpis: { total_spend: 100, total_revenue: 200 },
        channel_breakdown: [{ channel: 'Google', spend: 100, revenue: 200 }],
      }),
    );
    window.history.replaceState({}, '', '/recommendations');
    getRecommendations.mockClear();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('keeps decisions across route changes without persisting them', async () => {
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Insights' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Next: See AI Recommendations' }));

    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(
      Object.keys(localStorage).some((key) => key.startsWith('appliedRecommendations:')),
    ).toBe(false);
    expect(getRecommendations).toHaveBeenCalledTimes(2);

    fireEvent.click(await screen.findByRole('button', { name: 'Start New Analysis' }));
    expect(await screen.findByText('Upload your marketing data')).toBeTruthy();
    expect(localStorage.getItem('lastAnalysis:demo-user')).toBeNull();
  });
});
