// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import {
  askQuestion,
  deleteAnalysis,
  getAnalysisHistory,
  getRecommendationStatuses,
  getRecommendations,
  saveRecommendationStatus,
} from '../../src/services/api';

vi.mock('../../src/services/api', () => ({
  analyzeFile: vi.fn(),
  askQuestion: vi.fn(),
  getAnalysisHistory: vi.fn(async () => ({ analyses: [] })),
  deleteAnalysis: vi.fn(async () => ({ success: true })),
  getRecommendationStatuses: vi.fn(async () => ({ statuses: {} })),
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
      {
        id: 'rec-3',
        title: 'Maintain Video',
        channel: 'YouTube',
        priority: 'Low',
        effort: 'Low',
        spend: 50,
        revenue: 100,
        roi: 100,
        action: 'Maintain Video investment.',
      },
    ],
    summary: { high_count: 1, estimated_impact: 'Positive' },
  })),
  saveRecommendationStatus: vi.fn(async () => ({ success: true, saved: true })),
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

describe('App recommendation decision persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'lastAnalysis:demo-user',
      JSON.stringify({
        client_analysis_id: 'analysis-session',
        market: 'China',
        kpis: { total_spend: 100, total_revenue: 200 },
        channel_breakdown: [{ channel: 'Google', spend: 100, revenue: 200 }],
      }),
    );
    window.history.replaceState({}, '', '/recommendations');
    getAnalysisHistory.mockReset();
    getAnalysisHistory.mockResolvedValue({ analyses: [] });
    deleteAnalysis.mockReset();
    deleteAnalysis.mockResolvedValue({ success: true });
    getRecommendations.mockClear();
    askQuestion.mockClear();
    getRecommendationStatuses.mockReset();
    getRecommendationStatuses.mockResolvedValue({ statuses: {} });
    saveRecommendationStatus.mockReset();
    saveRecommendationStatus.mockResolvedValue({ success: true, saved: true });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('keeps decisions across route changes and clears them for a new analysis', async () => {
    render(<App />);

    const cards = await screen.findAllByRole('article');
    fireEvent.click(within(cards[0]).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    fireEvent.click(within(cards[1]).getByRole('button', { name: 'Reject' }));
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Back to Insights' }));
    fireEvent.click(screen.getByRole('button', { name: '3. Recommendations' }));

    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();
    expect(
      Object.keys(localStorage).some((key) => key.startsWith('appliedRecommendations:')),
    ).toBe(false);
    expect(getRecommendations).toHaveBeenCalledTimes(2);

    fireEvent.click(await screen.findByRole('button', { name: 'Start New Analysis' }));
    expect(await screen.findByText('Configure Market & Campaign Dataset')).toBeTruthy();
    expect(localStorage.getItem('lastAnalysis:demo-user')).toBeNull();
  });

  it('restores a saved recommendation decision after the app reloads', async () => {
    const persistedStatuses = {};
    getRecommendationStatuses.mockImplementation(async (analysisId) => ({
      statuses: persistedStatuses[analysisId] || {},
    }));
    saveRecommendationStatus.mockImplementation(async ({ analysisId, recommendationId, status }) => {
      persistedStatuses[analysisId] = {
        ...(persistedStatuses[analysisId] || {}),
        [recommendationId]: status,
      };
      return { success: true, saved: true };
    });

    const firstRender = render(<App />);
    const cards = await screen.findAllByRole('article');
    fireEvent.click(within(cards[0]).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    fireEvent.click(within(cards[1]).getByRole('button', { name: 'Reject' }));
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();
    fireEvent.click(within(cards[2]).getByRole('button', { name: 'Later' }));
    expect(await screen.findByText(/Decision: Later/)).toBeTruthy();

    expect(saveRecommendationStatus).toHaveBeenNthCalledWith(1, {
      analysisId: 'analysis-session',
      recommendationId: 'rec-1',
      status: 'approved',
      userId: 'demo-user',
    });
    expect(saveRecommendationStatus).toHaveBeenNthCalledWith(2, {
      analysisId: 'analysis-session',
      recommendationId: 'rec-2',
      status: 'rejected',
      userId: 'demo-user',
    });
    expect(saveRecommendationStatus).toHaveBeenNthCalledWith(3, {
      analysisId: 'analysis-session',
      recommendationId: 'rec-3',
      status: 'later',
      userId: 'demo-user',
    });

    firstRender.unmount();
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();
    expect(await screen.findByText(/Decision: Later/)).toBeTruthy();
    expect(getRecommendationStatuses).toHaveBeenLastCalledWith('analysis-session', 'demo-user');
  });

  it('displays ask responses with evidence grounded in the saved analysis context', async () => {
    window.history.replaceState({}, '', '/results');
    localStorage.setItem(
      'analysisHistory:demo-user',
      JSON.stringify([
        {
          id: 'chile-analysis',
          market: 'Chile',
          fileName: 'chile.csv',
          analysis: {
            kpis: { total_spend: 50, total_revenue: 125 },
            channel_breakdown: [{ channel: 'Email', spend: 50, revenue: 125 }],
          },
        },
      ]),
    );
    askQuestion.mockResolvedValueOnce({
      answer: 'Search generated twice its spend.',
      evidence: 'The analysis records $100 spend and $200 revenue for Google.',
    });
    render(<App />);

    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'How did Google perform?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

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
        compare_data: expect.objectContaining({
          market: 'Chile',
          analysis: expect.objectContaining({
            kpis: { total_spend: 50, total_revenue: 125 },
          }),
        }),
      }),
    );
  });

  it('sends the previous assistant answer so follow-up questions resolve references', async () => {
    window.history.replaceState({}, '', '/results');
    askQuestion
      .mockResolvedValueOnce({
        answer: 'The Spring Atelier campaign is the best performer.',
      })
      .mockResolvedValueOnce({
        answer: 'Spring Atelier is outperforming based on its campaign results.',
      });
    render(<App />);

    const chatInput = screen.getByPlaceholderText(/Ask AMIA about this analysis/);
    fireEvent.change(chatInput, { target: { value: 'Which campaign is best?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));
    expect(await screen.findByText('The Spring Atelier campaign is the best performer.')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'Why is it outperforming?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(
      await screen.findByText('Spring Atelier is outperforming based on its campaign results.'),
    ).toBeTruthy();
    expect(askQuestion).toHaveBeenNthCalledWith(
      2,
      'Why is it outperforming?',
      expect.objectContaining({
        history: [
          { role: 'user', content: 'Which campaign is best?' },
          { role: 'assistant', content: 'The Spring Atelier campaign is the best performer.' },
        ],
      }),
    );
  });

  it('opens and closes the AMIA chat without replacing the insights screen', () => {
    window.history.replaceState({}, '', '/results');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Close AMIA chat' }));
    expect(screen.queryByPlaceholderText(/Ask AMIA about this analysis/)).toBeNull();
    expect(screen.getByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Ask AMIA chat closed. Open chat' }));
    expect(screen.getByPlaceholderText(/Ask AMIA about this analysis/)).toBeTruthy();
  });

  it('opens the dedicated Analysis History page from the top-bar action', async () => {
    window.history.replaceState({}, '', '/recommendations');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Reopen Previous Analysis/ }));

    expect(await screen.findByRole('heading', { name: 'Analysis History & Comparison' })).toBeTruthy();
    expect(window.location.pathname).toBe('/history');
  });

  it('asks the existing AI endpoint with recommendation context from the review screen', async () => {
    window.history.replaceState({}, '', '/recommendations');
    askQuestion.mockResolvedValueOnce({
      answer: 'Scale Search based on the supplied campaign results.',
      evidence: 'Search generated $200 from $100 in spend.',
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Ask AMIA (Chat Closed)' }));
    expect(screen.getByRole('button', { name: 'Ask AMIA (Chat Open)' })).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about these recommendations/), {
      target: { value: 'Why should we scale Search?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(await screen.findByText(/Search generated \$200 from \$100 in spend/)).toBeTruthy();
    expect(askQuestion).toHaveBeenCalledWith(
      'Why should we scale Search?',
      expect.objectContaining({
        market: 'China',
        analysis: expect.objectContaining({
          recommendations: expect.arrayContaining([
            expect.objectContaining({ title: 'Scale Search' }),
          ]),
        }),
      }),
    );
  });

  it('saves the active recommendation analysis to local history', () => {
    window.history.replaceState({}, '', '/recommendations');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Save to Analysis History' }));

    const savedHistory = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    expect(savedHistory).toHaveLength(1);
    expect(savedHistory[0]).toMatchObject({
      market: 'China',
      analysis: { client_analysis_id: 'analysis-session' },
    });
    expect(screen.getByRole('button', { name: 'Saved to Analysis History' })).toBeTruthy();
  });

  it('deletes a saved analysis and its local cache, then keeps it deleted after reload', async () => {
    let persistedRows = [
      {
        id: '10000000-0000-4000-8000-000000000001',
        market: 'China',
        file_name: 'first.csv',
        created_at: '2026-12-16T10:00:00Z',
        raw_response: {
          client_analysis_id: 'client-analysis-one',
          market: 'China',
          kpis: { total_spend: 100, total_revenue: 200, roi: 100 },
          channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 200 }],
        },
      },
      {
        id: '10000000-0000-4000-8000-000000000002',
        market: 'Chile',
        file_name: 'second.csv',
        created_at: '2026-12-15T10:00:00Z',
        raw_response: {
          client_analysis_id: 'client-analysis-two',
          market: 'Chile',
          kpis: { total_spend: 50, total_revenue: 125, roi: 150 },
          channel_breakdown: [{ channel: 'Email', spend: 50, revenue: 125 }],
        },
      },
    ];
    const savedLocalEntries = persistedRows.map((row) => ({
      id: row.id,
      market: row.market,
      fileName: row.file_name,
      createdAt: row.created_at,
      analysis: row.raw_response,
    }));
    localStorage.setItem('analysisHistory:demo-user', JSON.stringify(savedLocalEntries));
    localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(persistedRows[0].raw_response));
    getAnalysisHistory.mockImplementation(async () => ({ analyses: persistedRows }));
    let finishDelete;
    deleteAnalysis.mockImplementation(
      () => new Promise((resolve) => {
        finishDelete = (response) => {
          persistedRows = persistedRows.filter((row) => row.id !== '10000000-0000-4000-8000-000000000001');
          resolve(response);
        };
      }),
    );
    window.history.replaceState({}, '', '/history');

    const firstRender = render(<App />);
    expect(await screen.findByText('Saved analysis sessions (2)', { exact: true })).toBeTruthy();
    expect(screen.getByText('2 Saved')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete analysis first.csv' }));
    expect(
      await screen.findByText(
        'Delete this analysis? This will also delete its decisions. This cannot be undone.',
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete', exact: true }));

    expect(await screen.findByText('Deleting...')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete analysis second.csv' }).disabled).toBe(false);
    await act(async () => finishDelete({ success: true }));

    expect(await screen.findByText('Analysis deleted')).toBeTruthy();
    expect(await screen.findByText('Saved analysis sessions (1)', { exact: true })).toBeTruthy();
    expect(screen.getByText('1 Saved')).toBeTruthy();
    expect(screen.queryByText('first.csv')).toBeNull();
    expect(screen.getAllByText('second.csv').length).toBeGreaterThan(0);
    expect(localStorage.getItem('lastAnalysis:demo-user')).toBeNull();
    expect(
      JSON.parse(localStorage.getItem('analysisHistory:demo-user')).some(
        (entry) => entry.id === '10000000-0000-4000-8000-000000000001' ||
          entry.analysis?.client_analysis_id === 'client-analysis-one',
      ),
    ).toBe(false);
    expect(deleteAnalysis).toHaveBeenCalledWith(
      '10000000-0000-4000-8000-000000000001',
      'demo-user',
    );

    firstRender.unmount();
    render(<App />);

    expect(await screen.findByText('Saved analysis sessions (1)', { exact: true })).toBeTruthy();
    expect(screen.queryByText('first.csv')).toBeNull();
    expect(screen.getAllByText('second.csv').length).toBeGreaterThan(0);
  });

  it('keeps a saved analysis visible and shows an error when deletion fails', async () => {
    const savedAnalysis = {
      id: '10000000-0000-4000-8000-000000000003',
      market: 'China',
      file_name: 'retry.csv',
      created_at: '2026-12-16T10:00:00Z',
      raw_response: {
        client_analysis_id: 'client-analysis-retry',
        market: 'China',
        kpis: { total_spend: 100, total_revenue: 200 },
        channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 200 }],
      },
    };
    getAnalysisHistory.mockResolvedValue({ analyses: [savedAnalysis] });
    deleteAnalysis.mockRejectedValueOnce(new Error('Supabase unavailable'));
    window.history.replaceState({}, '', '/history');
    render(<App />);

    expect(await screen.findByText('Saved analysis sessions (1)', { exact: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete analysis retry.csv' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete', exact: true }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not delete, try again',
    );
    expect(screen.getAllByText('retry.csv').length).toBeGreaterThan(0);
    expect(screen.getByText('Saved analysis sessions (1)', { exact: true })).toBeTruthy();
  });
});
