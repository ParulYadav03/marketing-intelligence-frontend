// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { askQuestion, getRecommendations } from '../../src/services/api';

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
      {
        id: 'rec-2',
        title: 'Reduce Social',
        channel: 'Meta',
        priority: 'Medium',
        effort: 'Low',
        spend: 80,
        revenue: 40,
        roi: -50,
        action: 'Reduce Social budget.',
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

    await screen.findAllByRole('button', { name: 'Approve' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Approve' })[0]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Reject' })[1]);
    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Insights' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Next: See AI Recommendations' }));

    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();
    expect(
      Object.keys(localStorage).some((key) => key.startsWith('appliedRecommendations:')),
    ).toBe(false);
    expect(getRecommendations).toHaveBeenCalledTimes(2);

    fireEvent.click(await screen.findByRole('button', { name: 'Start New Analysis' }));
    expect(await screen.findByText('Upload your marketing data')).toBeTruthy();
    expect(localStorage.getItem('lastAnalysis:demo-user')).toBeNull();
  });

  it('displays ask responses with evidence grounded in the saved analysis context', async () => {
    window.history.replaceState({}, '', '/results');
    askQuestion.mockResolvedValueOnce({
      answer: 'Search generated twice its spend.',
      evidence: 'The analysis records $100 spend and $200 revenue for Google.',
    });
    render(<App />);

    fireEvent.change(screen.getByPlaceholderText('Ask about this analysis...'), {
      target: { value: 'How did Google perform?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(
      await screen.findByText(/The analysis records \$100 spend and \$200 revenue for Google\./),
    ).toBeTruthy();
    expect(askQuestion).toHaveBeenCalledWith(
      'How did Google perform?',
      expect.objectContaining({
        market: 'China',
        analysis: expect.objectContaining({
          client_analysis_id: 'analysis-session',
          kpis: { total_spend: 100, total_revenue: 200 },
        }),
      }),
    );
  });
});
