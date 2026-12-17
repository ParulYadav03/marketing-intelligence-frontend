// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import {
  askQuestion,
  deleteAnalysis,
  generateMarketIcpProfile,
  getAnalysisHistory,
  getRecommendationStatuses,
  getRecommendations,
  saveRecommendationStatus,
} from '../../src/services/api';

vi.mock('../../src/services/api', () => ({
  analyzeFile: vi.fn(),
  askQuestion: vi.fn(),
  checkAiHealth: vi.fn(async () => ({ status: 'ok', ai_available: true })),
  getAnalysisHistory: vi.fn(async () => ({ analyses: [] })),
  deleteAnalysis: vi.fn(async () => ({ success: true })),
  getRecommendationStatuses: vi.fn(async () => ({ statuses: {} })),
  getRecommendations: vi.fn(async (_analysis, _data, market = 'China') => ({
    market_icp_focus: market === 'China'
      ? 'Tier-1 City Ultra-HNW Fragrance Collectors'
      : 'London Private Fragrance Collectors',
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
        target_audience_icp: {
          primary_segment: market === 'China' ? 'China collector cohort' : 'London collector cohort',
          key_motivations: 'Rare, expertly crafted fragrances',
          channel_friction: 'Requires trusted specialist context',
        },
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
        target_audience: {
          primarySegment: 'Gift buyers researching premium scents',
          keyMotivations: 'Exclusive gifting experiences',
          channelFriction: 'Cold social traffic converts poorly',
        },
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
        primary_segment: 'Niche scent enthusiasts',
        key_motivations: 'Discovery and craft storytelling',
        channel_friction: 'Needs high-quality creative',
      },
    ],
    summary: { high_count: 1, estimated_impact: 'Positive' },
  })),
  generateMarketIcpProfile: vi.fn(async ({ market }) => ({
    success: true,
    status: 'generated',
    market,
    who: {
      age_band: 'Not available in supplied dataset; customer age was not measured.',
      motivation: market === 'China' ? 'China ICP motivation' : 'London ICP motivation',
      occasion: 'Strategic hypothesis based on the market context.',
      evidence: 'Based on: Google',
    },
    behaviour: `${market} evidence-led buying behaviour.`,
    best_channels: [{ channel: 'Google', why: 'Strongest supported channel in the analysis.' }],
    what_not_to_do: ['Avoid discounts.', 'Avoid mass ads.', 'Avoid broad untargeted outreach.'],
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
    localStorage.setItem('analysisHistory:demo-user', JSON.stringify([{
      id: 'analysis-session',
      market: 'China',
      fileName: 'seed.csv',
      createdAt: '2026-01-01',
      roi: 2,
      analysis: { client_analysis_id: 'analysis-session', market: 'China', kpis: { total_spend: 100, total_revenue: 200 }, channel_breakdown: [{ channel: 'Google', spend: 100, revenue: 200 }] },
    }]));
    window.history.replaceState({}, '', '/recommendations');
    getAnalysisHistory.mockReset();
    getAnalysisHistory.mockResolvedValue({ analyses: [] });
    deleteAnalysis.mockReset();
    deleteAnalysis.mockResolvedValue({ success: true });
    getRecommendations.mockClear();
    askQuestion.mockReset();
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
    await screen.findByText('AI connected');
    fireEvent.click(screen.getByRole('button', { name: 'Step 3 - Strategic Recommendations' }));

    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();
    expect(
      Object.keys(localStorage).some((key) => key.startsWith('appliedRecommendations:')),
    ).toBe(false);
    expect(getRecommendations).toHaveBeenCalledTimes(2);

    fireEvent.click(await screen.findByRole('button', { name: 'Start New Analysis' }));
    expect(await screen.findByText('Configure Market & Campaign Dataset')).toBeTruthy();
    expect(localStorage.getItem('lastAnalysis:demo-user')).toBeNull();
    expect(localStorage.getItem('selectedMarket:demo-user')).toBeNull();
  }, 10000);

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
    await screen.findByText('AI connected');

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
    await screen.findByText('AI connected');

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

  it('opens Analysis History from the top-bar action', async () => {
    window.history.replaceState({}, '', '/recommendations');
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Reopen Previous Analysis' }));

    expect(await screen.findByRole('heading', { name: 'Analysis History' })).toBeTruthy();
    expect(window.location.pathname).toBe('/history');
  });

  it('opens the dedicated market comparison route and highlights sidebar step four', async () => {
    window.history.replaceState({}, '', '/market-comparison');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Market Comparison' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '4. Market Comparison' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: '5. Analysis History' })).toBeTruthy();
    const topNavigation = screen.getByRole('navigation', { name: 'Current and next steps' });
    expect(within(topNavigation).getByRole('button', { name: 'Step 4 - Market Comparison' }).getAttribute('aria-current')).toBe('step');
    expect(within(topNavigation).getByRole('button', { name: 'Step 5 - Analysis History' })).toBeTruthy();
    expect(topNavigation.textContent).not.toContain('Step 1');
    expect(topNavigation.textContent).not.toContain('Step 2');
    expect(topNavigation.textContent).not.toContain('Step 3');
  });

  it('opens AMIA from market comparison without leaving the comparison screen', async () => {
    const savedAnalysis = {
      client_analysis_id: 'comparison-analysis',
      market: 'China',
      kpis: { total_spend: 100, total_revenue: 200, roi: 100 },
      channel_breakdown: [{ channel: 'Google', spend: 100, revenue: 200 }],
      recommendations: [],
    };
    const secondAnalysis = {
      client_analysis_id: 'comparison-analysis-chile',
      market: 'Chile',
      kpis: { total_spend: 50, total_revenue: 125, roi: 150 },
      channel_breakdown: [{ channel: 'Search', spend: 50, revenue: 125 }],
      recommendations: [],
    };
    localStorage.setItem('analysisHistory:demo-user', JSON.stringify([{
      id: 'comparison-analysis',
      market: 'China',
      fileName: 'china.csv',
      createdAt: '2026-12-16T10:00:00Z',
      analysis: savedAnalysis,
    }, {
      id: 'comparison-analysis-chile',
      market: 'Chile',
      fileName: 'chile.csv',
      createdAt: '2026-12-15T10:00:00Z',
      analysis: secondAnalysis,
    }]));
    window.history.replaceState({}, '', '/market-comparison');
    render(<App />);

    await screen.findByRole('combobox', { name: 'Saved analysis 1' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved analysis 1' }), {
      target: { value: 'comparison-analysis' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved analysis 2' }), {
      target: { value: 'comparison-analysis-chile' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Ask AMIA (Chat Closed)' }));

    expect(await screen.findByRole('heading', { name: 'Market Comparison' })).toBeTruthy();
    expect(await screen.findByPlaceholderText(/Ask AMIA about these recommendations/)).toBeTruthy();
    expect(window.location.pathname).toBe('/market-comparison');
  });

  it('uses the selected saved comparison analysis for AMIA questions in place', async () => {
    const savedAnalysis = {
      client_analysis_id: 'comparison-analysis',
      market: 'China',
      kpis: { total_spend: 100, total_revenue: 200, roi: 100 },
      channel_breakdown: [{ channel: 'Google', spend: 100, revenue: 200 }],
      recommendations: [],
    };
    const secondAnalysis = {
      client_analysis_id: 'comparison-analysis-chile',
      market: 'Chile',
      kpis: { total_spend: 50, total_revenue: 125, roi: 150 },
      channel_breakdown: [{ channel: 'Search', spend: 50, revenue: 125 }],
      recommendations: [],
    };
    localStorage.setItem('analysisHistory:demo-user', JSON.stringify([{
      id: 'comparison-analysis',
      market: 'China',
      fileName: 'china.csv',
      createdAt: '2026-12-16T10:00:00Z',
      analysis: savedAnalysis,
    }, {
      id: 'comparison-analysis-chile',
      market: 'Chile',
      fileName: 'chile.csv',
      createdAt: '2026-12-15T10:00:00Z',
      analysis: secondAnalysis,
    }]));
    window.history.replaceState({}, '', '/market-comparison');
    askQuestion.mockResolvedValueOnce({
      answer: 'China and Chile show different campaign outcomes.',
    }).mockResolvedValueOnce({
      answer: 'Google returned twice the spend.',
      evidence: 'Revenue was $200 from $100 in spend.',
    });
    render(<App />);

    await screen.findByRole('combobox', { name: 'Saved analysis 1' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved analysis 1' }), {
      target: { value: 'comparison-analysis' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved analysis 2' }), {
      target: { value: 'comparison-analysis-chile' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Ask AMIA (Chat Closed)' }));
    fireEvent.change(await screen.findByPlaceholderText(/Ask AMIA about these recommendations/), {
      target: { value: 'How did Google perform?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(await screen.findByText(/Revenue was \$200 from \$100 in spend/)).toBeTruthy();
    expect(askQuestion).toHaveBeenCalledWith(
      'How did Google perform?',
      expect.objectContaining({
        market: 'China',
        analysis: expect.objectContaining({
          client_analysis_id: 'comparison-analysis',
        }),
      }),
    );
    expect(window.location.pathname).toBe('/market-comparison');
  });

  it('asks the existing AI endpoint with recommendation context from the review screen', async () => {
    window.history.replaceState({}, '', '/recommendations');
    askQuestion.mockResolvedValueOnce({
      answer: 'Scale Search based on the supplied campaign results.',
      evidence: 'Search generated $200 from $100 in spend.',
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Ask AMIA (Chat Closed)' }));
    expect(screen.getByPlaceholderText(/Ask AMIA about these recommendations/)).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about these recommendations/), {
      target: { value: 'Why should we scale Search?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(askQuestion).toHaveBeenCalled();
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

  it('saves the active recommendation and decisions to history, then redirects there', async () => {
    window.history.replaceState({}, '', '/recommendations');
    render(<App />);

    const firstCard = (await screen.findAllByRole('article'))[0];
    fireEvent.click(within(firstCard).getByRole('button', { name: 'Approve' }));
    expect(await within(firstCard).findByRole('button', { name: 'Approved' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save to Analysis History' }));
    expect(await screen.findByRole('heading', { name: 'Analysis History' })).toBeTruthy();

    const savedHistory = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    expect(savedHistory).toHaveLength(1);
    expect(savedHistory[0]).toMatchObject({
      market: 'China',
      analysis: {
        client_analysis_id: 'analysis-session',
        recommendation_statuses: { 'rec-1': 'approved' },
      },
      recommendationStatuses: { 'rec-1': 'approved' },
    });
    fireEvent.click(screen.getByRole('button', { name: '3. Strategic Recommendations' }));
    expect(await screen.findByRole('button', { name: 'Saved to Analysis History' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('analysisHistory:demo-user'))).toHaveLength(1);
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
    expect(await screen.findByText('Select 2-3 saved analyses. Same-market comparisons are allowed.', { exact: true })).toBeTruthy();
    expect(screen.getByText('2 Saved')).toBeTruthy();
    await act(async () => {
      const historyRequest = getAnalysisHistory.mock.results.slice(-1)[0]?.value;
      if (historyRequest) await historyRequest;
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete analysis first.csv' }));
    expect(await screen.findByText(/Are you sure\?/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete', exact: true }));

    expect(await screen.findByText('Deleting...')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete analysis second.csv' }).disabled).toBe(false);
    await act(async () => finishDelete({ success: true }));

    expect(await screen.findByText('Analysis deleted')).toBeTruthy();
    expect(await screen.findByText('Select 2-3 saved analyses. Same-market comparisons are allowed.', { exact: true })).toBeTruthy();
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

    expect(await screen.findByText('Select 2-3 saved analyses. Same-market comparisons are allowed.', { exact: true })).toBeTruthy();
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

    expect(await screen.findByRole('button', { name: 'Delete analysis retry.csv' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete analysis retry.csv' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete', exact: true }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Delete failed, please retry',
    );
    expect(screen.getAllByText('retry.csv').length).toBeGreaterThan(0);
    expect(screen.getByText('Select 2-3 saved analyses. Same-market comparisons are allowed.', { exact: true })).toBeTruthy();
  });

  it('removes legacy browser-only analyses without calling the backend delete endpoint', async () => {
    localStorage.setItem(
      'analysisHistory:demo-user',
      JSON.stringify([{
        id: '3',
        market: 'China',
        fileName: 'legacy.csv',
        createdAt: '2026-12-16T10:00:00Z',
        analysis: {
          kpis: { total_spend: 100, total_revenue: 200 },
          channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 200 }],
        },
      }]),
    );
    getAnalysisHistory.mockResolvedValue({ analyses: [] });
    window.history.replaceState({}, '', '/history');
    render(<App />);

    expect(await screen.findByText('Select 2-3 saved analyses. Same-market comparisons are allowed.', { exact: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete analysis legacy.csv' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete', exact: true }));

    expect(await screen.findByText('Local analysis removed')).toBeTruthy();
    expect(screen.queryByText('legacy.csv')).toBeNull();
    expect(JSON.parse(localStorage.getItem('analysisHistory:demo-user'))).toEqual([]);
    expect(deleteAnalysis).not.toHaveBeenCalled();
  });

  it('does not expose a separate ICP route or sidebar item', async () => {
    localStorage.removeItem('lastAnalysis:demo-user');
    window.history.replaceState({}, '', '/icp');
    render(<App />);

    expect(await screen.findByText('Configure Market & Campaign Dataset')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'ICP / Ideal Customer' })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Ideal Customer Profile/ })).toBeNull();
  });

  it('keeps the recommendations destination accessible from the collapsed mobile sidebar', async () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    window.history.replaceState({}, '', '/results');

    try {
      render(<App />);
      expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'ICP / Ideal Customer' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: '3. Strategic Recommendations' }));

      expect(await screen.findByRole('heading', { name: 'Strategic Recommendations - China' })).toBeTruthy();
      expect(screen.getByRole('button', { name: '3. Strategic Recommendations' }).getAttribute('aria-current')).toBe('page');
    } finally {
      cleanup();
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
    }
  });

  it('loads ICP from its backend endpoint, keeps it in the side panel, and refreshes it by market', async () => {
    const unitedKingdomAnalysis = {
      client_analysis_id: 'uk-analysis',
      market: 'United Kingdom (London)',
      kpis: { total_spend: 400, total_revenue: 900 },
      channel_breakdown: [{ channel: 'Google', spend: 400, revenue: 900 }],
    };
    const currentHistory = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    localStorage.setItem(
      'analysisHistory:demo-user',
      JSON.stringify([
        ...currentHistory,
        {
          id: 'uk-analysis',
          market: 'United Kingdom (London)',
          fileName: 'london.csv',
          analysis: unitedKingdomAnalysis,
        },
      ]),
    );
    window.history.replaceState({}, '', '/recommendations');
    render(<App />);

    expect(await screen.findByText('China ICP')).toBeTruthy();
    const strategyPanel = screen.getByRole('complementary', { name: 'Market strategy and budget for China' });
    expect(within(strategyPanel).getByText('Based on: Google')).toBeTruthy();
    expect(within(strategyPanel).getByText('China evidence-led buying behaviour')).toBeTruthy();
    const firstRecommendation = screen.getAllByRole('article').find((card) =>
      card.textContent.includes('Scale Search'),
    );
    expect(within(firstRecommendation).queryByRole('region', { name: 'Target Audience (ICP)' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'United Kingdom (London)' },
    });

    expect(await screen.findByText('London ICP')).toBeTruthy();
    expect(screen.queryByText('China ICP')).toBeNull();
    expect(getRecommendations).toHaveBeenLastCalledWith(
      expect.objectContaining({ client_analysis_id: 'uk-analysis', market: 'United Kingdom (London)' }),
      null,
      'United Kingdom (London)',
    );
    expect(generateMarketIcpProfile).toHaveBeenLastCalledWith({
      analysis: expect.objectContaining({ client_analysis_id: 'uk-analysis', market: 'United Kingdom (London)' }),
      market: 'United Kingdom (London)',
    });

    fireEvent.click(within(screen.getAllByRole('article').find((card) =>
      card.textContent.includes('Scale Search'),
    )).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(saveRecommendationStatus).toHaveBeenCalledWith({
      analysisId: 'uk-analysis',
      recommendationId: 'rec-1',
      status: 'approved',
      userId: 'demo-user',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save to Analysis History' }));
    expect(await screen.findByRole('heading', { name: 'Analysis History' })).toBeTruthy();
    const savedHistory = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    expect(savedHistory).toHaveLength(2);
    expect(savedHistory.find((entry) => entry.id === 'uk-analysis').recommendationStatuses).toEqual({
      'rec-1': 'approved',
    });
  });
});
