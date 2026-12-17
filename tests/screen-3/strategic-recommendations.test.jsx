// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import {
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
  deleteAnalysis: vi.fn(async () => ({ success: true })),
  generateMarketIcpProfile: vi.fn(),
  getAnalysisHistory: vi.fn(),
  getRecommendationStatuses: vi.fn(),
  getRecommendations: vi.fn(),
  getSampleInsights: vi.fn(),
  saveRecommendationStatus: vi.fn(),
}));

vi.mock('../../src/services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

vi.mock('../../src/services/supabaseDb', () => ({
  getLatestAnalysisFromDb: vi.fn(() => new Promise(() => {})),
  saveAnalysisToDb: vi.fn(),
}));

const chinaAnalysis = {
  client_analysis_id: 'china-analysis',
  market: 'China',
  file_name: 'china.csv',
  kpis: { total_spend: 100, total_revenue: 200, total_conversions: 4, roi: 100 },
  channel_breakdown: [
    { channel: 'Search', spend: 100, revenue: 200, roi: 100, conversions: 4 },
    { channel: 'Meta', spend: 80, revenue: 96, roi: 20, conversions: 2 },
    { channel: 'Email', spend: 40, revenue: 80, roi: 100, conversions: 2 },
    { channel: 'YouTube', spend: 60, revenue: 90, roi: 50, conversions: 3 },
  ],
  campaign_breakdown: [
    { campaign: 'Search Brand', channel: 'Search', spend: 60, revenue: 150, roi: 150, conversions: 3 },
    { campaign: 'Search Generic', channel: 'Search', spend: 40, revenue: 50, roi: 25, conversions: 1 },
  ],
};

const chileAnalysis = {
  client_analysis_id: 'chile-analysis',
  market: 'Chile',
  file_name: 'chile.csv',
  kpis: { total_spend: 400, total_revenue: 1000, total_conversions: 8, roi: 150 },
  channel_breakdown: [
    { channel: 'Email', spend: 400, revenue: 1000, roi: 150, conversions: 8 },
    { channel: 'Meta', spend: 80, revenue: 120, roi: 50, conversions: 2 },
    { channel: 'Search', spend: 60, revenue: 90, roi: 50, conversions: 1 },
    { channel: 'YouTube', spend: 50, revenue: 75, roi: 50, conversions: 1 },
  ],
};

let persistedStatuses;

function historyEntry(analysis) {
  return {
    id: analysis.client_analysis_id,
    market: analysis.market,
    fileName: analysis.file_name,
    createdAt: '2026-12-01T10:00:00.000Z',
    analysis,
  };
}

function seedApp({ market = 'China' } = {}) {
  localStorage.clear();
  localStorage.setItem('selectedMarket:demo-user', market);
  localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(chinaAnalysis));
  localStorage.setItem(
    'analysisHistory:demo-user',
    JSON.stringify([historyEntry(chinaAnalysis), historyEntry(chileAnalysis)]),
  );
  window.history.replaceState({}, '', '/recommendations');
}

function makeRecommendations(analysis) {
  const channels = analysis.channel_breakdown.slice(0, 4);
  return channels.map((channelMetrics, index) => {
    const channel = channelMetrics.channel || 'Search';
    const titles = ['Scale', 'Maintain', 'Review', 'Validate'];
    const priorities = ['High', 'Medium', 'Low', 'Medium'];
    const reasons = [
      'Prioritize the channel with the strongest observed conversion intent.',
      'Maintain the current evidence-backed campaign structure.',
      'Review performance before reallocating budget.',
      'Validate creative before adjusting the campaign mix.',
    ];
    return {
      id: `${analysis.market}-rec-${index + 1}`,
      title: `${analysis.market} ${titles[index]} ${channel}`,
      channel,
      priority: priorities[index],
      spend: channelMetrics.spend,
      revenue: channelMetrics.revenue,
      roi: channelMetrics.roi,
      conversions: channelMetrics.conversions,
      estimated_impact: '$999 unverified revenue',
      reason: reasons[index],
    };
  });
}

describe('Screen 3 - Strategic Recommendations & Strategy Tool', () => {
  let originalBlob;
  let originalCreateObjectURL;
  let originalRevokeObjectURL;
  let blobConstructor;

  beforeEach(() => {
    persistedStatuses = {};
    seedApp();
    vi.clearAllMocks();
    getAnalysisHistory.mockResolvedValue({ analyses: [] });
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
    getRecommendations.mockImplementation(async (analysis, _data, market) => ({
      recommendations: makeRecommendations(analysis),
      market,
    }));
    generateMarketIcpProfile.mockImplementation(async ({ market, analysis }) => ({
      success: true,
      status: 'generated',
      market,
      who: {
        age_band: 'Age not measured in supplied dataset.',
        motivation: `${analysis.market} target audience motivation`,
        occasion: 'Premium fragrance gifting',
        evidence: `Based on ${analysis.channel_breakdown[0].channel}`,
      },
      behaviour: `${analysis.market} evidence-led buying behaviour.`,
      best_channels: [
        { channel: analysis.channel_breakdown[0].channel, why: 'Highest observed revenue.' },
      ],
      what_not_to_do: ['Avoid discounts.', 'Avoid mass ads.', 'Avoid broad untargeted outreach.'],
    }));

    originalBlob = globalThis.Blob;
    originalCreateObjectURL = window.URL.createObjectURL;
    originalRevokeObjectURL = window.URL.revokeObjectURL;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    globalThis.Blob = originalBlob;
    if (originalCreateObjectURL === undefined) delete window.URL.createObjectURL;
    else Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL });
    if (originalRevokeObjectURL === undefined) delete window.URL.revokeObjectURL;
    else Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL });
    vi.restoreAllMocks();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('keeps recommendations, ICP, and supporting analysis synchronized with the selected market', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Strategic Recommendations - China' })).toBeTruthy();
    expect(await screen.findByText(/China target/)).toBeTruthy();
    expect(await screen.findByText('China Scale Search')).toBeTruthy();
    expect(getRecommendations).toHaveBeenLastCalledWith(
      expect.objectContaining({ client_analysis_id: 'china-analysis', market: 'China' }),
      null,
      'China',
    );

    fireEvent.change(screen.getByLabelText('Target Market'), { target: { value: 'Chile' } });

    expect(await screen.findByRole('heading', { name: 'Strategic Recommendations - Chile' })).toBeTruthy();
    expect(await screen.findByText(/Chile target/)).toBeTruthy();
    expect(await screen.findByText('Chile Scale Email')).toBeTruthy();
    expect(screen.queryByText(/China target/)).toBeNull();
    expect(screen.queryByText('China Scale Search')).toBeNull();
    expect(getRecommendations).toHaveBeenLastCalledWith(
      expect.objectContaining({ client_analysis_id: 'chile-analysis', market: 'Chile' }),
      null,
      'Chile',
    );
    expect(generateMarketIcpProfile).toHaveBeenLastCalledWith({
      analysis: expect.objectContaining({ client_analysis_id: 'chile-analysis', market: 'Chile' }),
      market: 'Chile',
    });
  });

  it('renders recommendation rationale and only finite, analysis-grounded supporting figures', async () => {
    render(<App />);

    const card = (await screen.findAllByTestId('recommendation-card'))[0];
    expect(within(card).getByText(/Rationale:/)).toBeTruthy();
    expect(card.textContent).toContain('ROI:');
    expect(card.textContent).toContain('$100.00');
    expect(card.textContent).not.toMatch(/999|NaN|Infinity|undefined/);
  });

  it('shows an empty state and retries recommendation generation when the response is empty', async () => {
    getRecommendations.mockResolvedValueOnce({ recommendations: [] });
    render(<App />);

    expect(await screen.findByText('No recommendations yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry Generation' }));
    expect(await screen.findAllByTestId('recommendation-card')).toHaveLength(4);
    expect(getRecommendations).toHaveBeenCalledTimes(2);
  });

  it('persists decisions across navigation and reload, including later changes to a decision', async () => {
    const firstRender = render(<App />);
    const cards = await screen.findAllByTestId('recommendation-card');

    fireEvent.click(within(cards[0]).getByRole('button', { name: 'Approve' }));
    expect(await within(cards[0]).findByRole('button', { name: 'Approved' })).toBeTruthy();
    fireEvent.click(within(cards[0]).getByRole('button', { name: 'Reject' }));
    expect(await within(cards[0]).findByRole('button', { name: 'Rejected' })).toBeTruthy();
    fireEvent.click(within(cards[2]).getByRole('button', { name: 'Later' }));
    expect(await within(cards[2]).findByText(/Decision: Later/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '2. Performance & Ask AI' }));
    expect(await screen.findByText('AI connected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '3. Strategic Recommendations' }));
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();
    expect(await screen.findByText(/Decision: Later/)).toBeTruthy();

    firstRender.unmount();
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Rejected' })).toBeTruthy();
    expect(await screen.findByText(/Decision: Later/)).toBeTruthy();
    expect(persistedStatuses['china-analysis']).toMatchObject({
      'China-rec-1': 'rejected',
      'China-rec-3': 'later',
    });
  });

  it('shows saving only on the chosen decision and ignores a conflicting click on that card', async () => {
    let resolveDecision;
    const pendingDecision = new Promise((resolve) => {
      resolveDecision = resolve;
    });
    saveRecommendationStatus.mockReturnValue(pendingDecision);
    render(<App />);

    const cards = await screen.findAllByTestId('recommendation-card');
    const firstCard = cards[0];
    fireEvent.click(within(firstCard).getByRole('button', { name: 'Approve' }));

    const savingButton = within(firstCard).getByRole('button', { name: 'Saving...' });
    expect(savingButton.disabled).toBe(true);
    expect(within(firstCard).getByRole('button', { name: 'Reject' }).disabled).toBe(false);
    expect(within(firstCard).getByRole('button', { name: 'Later' }).disabled).toBe(false);
    expect(within(cards[1]).queryByRole('button', { name: 'Saving...' })).toBeNull();

    fireEvent.click(within(firstCard).getByRole('button', { name: 'Reject' }));
    expect(saveRecommendationStatus).toHaveBeenCalledTimes(1);
    expect(within(firstCard).getByRole('button', { name: 'Saving...' })).toBe(savingButton);

    await act(async () => {
      resolveDecision({ success: true, saved: true });
      await pendingDecision;
    });

    expect(await within(firstCard).findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(within(firstCard).getByRole('button', { name: 'Reject' }).disabled).toBe(false);
    expect(within(firstCard).getByRole('button', { name: 'Later' }).disabled).toBe(false);
  });

  it('shows saving only on Reject while its decision is pending', async () => {
    let resolveDecision;
    const pendingDecision = new Promise((resolve) => {
      resolveDecision = resolve;
    });
    saveRecommendationStatus.mockReturnValue(pendingDecision);
    render(<App />);

    const card = (await screen.findAllByTestId('recommendation-card'))[0];
    fireEvent.click(within(card).getByRole('button', { name: 'Reject' }));

    expect(within(card).getByRole('button', { name: 'Saving...' }).disabled).toBe(true);
    expect(within(card).getByRole('button', { name: 'Approve' }).disabled).toBe(false);
    expect(within(card).getByRole('button', { name: 'Later' }).disabled).toBe(false);

    await act(async () => {
      resolveDecision({ success: true, saved: true });
      await pendingDecision;
    });
    expect(await within(card).findByRole('button', { name: 'Rejected' })).toBeTruthy();
  });

  it('uses a separate Approve All loading state from history saving', async () => {
    const resolveDecisions = [];
    saveRecommendationStatus.mockImplementation(() => new Promise((resolve) => {
      resolveDecisions.push(resolve);
    }));
    render(<App />);
    await screen.findAllByTestId('recommendation-card');

    fireEvent.click(screen.getByRole('button', { name: 'Approve All' }));
    expect(screen.getByRole('button', { name: 'Approving...' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Save to Analysis History' }).disabled).toBe(false);

    await act(async () => {
      resolveDecisions.forEach((resolve) => resolve({ success: true, saved: true }));
      await Promise.resolve();
    });
    expect(await screen.findByRole('button', { name: 'All Reviewed' })).toBeTruthy();
  });

  it('filters duplicate recommendation figures and explains when no distinct option remains', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const [first] = makeRecommendations(chinaAnalysis);
    getRecommendations.mockResolvedValueOnce({
      recommendations: [
        first,
        { ...first, title: 'Duplicate Google recommendation' },
      ],
    });
    render(<App />);

    expect(await screen.findAllByTestId('recommendation-card')).toHaveLength(1);
    expect(screen.getByText('China Scale Search')).toBeTruthy();
    expect(screen.queryByText('Duplicate Google recommendation')).toBeNull();
    expect(screen.getByText('No more distinct recommendations are available for this analysis.')).toBeTruthy();
    expect(warn).toHaveBeenCalledWith(
      'Duplicate recommendation filtered',
      expect.objectContaining({ channel: 'search' }),
    );
  });

  it('keeps recommendations when their supporting channel figures differ', async () => {
    const [first, second] = makeRecommendations(chinaAnalysis);
    getRecommendations.mockResolvedValueOnce({ recommendations: [first, second] });
    render(<App />);

    expect(await screen.findAllByTestId('recommendation-card')).toHaveLength(2);
    expect(screen.getByText('China Scale Search')).toBeTruthy();
    expect(screen.getByText('China Maintain Meta')).toBeTruthy();
  });

  it('uses grounded campaign figures to keep distinct same-channel recommendations', async () => {
    const [recommendation] = makeRecommendations(chinaAnalysis);
    getRecommendations.mockResolvedValueOnce({
      recommendations: [
        { ...recommendation, id: 'brand-search', title: 'Scale Brand Search', campaign: 'Search Brand' },
        { ...recommendation, id: 'generic-search', title: 'Review Generic Search', campaign: 'Search Generic' },
      ],
    });
    render(<App />);

    const cards = await screen.findAllByTestId('recommendation-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('ROI: 150.00%');
    expect(cards[0].textContent).toContain('$60.00');
    expect(cards[1].textContent).toContain('ROI: 25.00%');
    expect(cards[1].textContent).toContain('$40.00');
  });

  it('filters cards by status and approves all pending recommendations', async () => {
    render(<App />);
    await screen.findAllByTestId('recommendation-card');

    fireEvent.click(screen.getByRole('button', { name: 'Pending (4)' }));
    expect(screen.getAllByTestId('recommendation-card')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Approved (0)' }));
    expect(screen.getByText('No approved recommendations')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All (4)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve All' }));
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Approved' })).toHaveLength(4);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Approved (4)' }));
    expect(screen.getAllByTestId('recommendation-card')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Pending (0)' }));
    expect(screen.getByText('No pending recommendations')).toBeTruthy();
  });

  it('opens the strategy drawer and updates only the budget preview with safe projections', async () => {
    render(<App />);
    const firstCard = (await screen.findAllByTestId('recommendation-card'))[0];
    const originalMetrics = within(firstCard).getByTestId('recommendation-metric-chips').textContent;
    const strategyPanel = screen.getByRole('complementary', { name: 'Market strategy and budget for China' });

    fireEvent.click(within(strategyPanel).getByRole('button', { name: 'Close strategy tool' }));
    fireEvent.click(screen.getByRole('button', { name: 'Strategy Tool' }));
    const reopenedPanel = screen.getByRole('complementary', { name: 'Market strategy and budget for China' });
    const slider = within(reopenedPanel).getByRole('slider', { name: 'Budget adjustment' });
    fireEvent.change(slider, { target: { value: '20' } });
    expect(within(reopenedPanel).getByText('$120.00')).toBeTruthy();
    expect(within(reopenedPanel).getByText('$232.00')).toBeTruthy();
    fireEvent.change(slider, { target: { value: '40' } });
    expect(within(reopenedPanel).getByRole('alert').textContent).toContain('premium positioning');
    expect(within(firstCard).getByTestId('recommendation-metric-chips').textContent).toBe(originalMetrics);

    fireEvent.click(within(reopenedPanel).getByRole('button', { name: 'Close strategy tool' }));
    fireEvent.click(screen.getByRole('button', { name: 'Strategy Tool' }));
    expect(screen.getByRole('slider', { name: 'Budget adjustment' }).value).toBe('0');
  });

  it('exports selected-market KPIs and approved, rejected, later, and pending decisions as CSV', async () => {
    const createdBlobs = [];
    blobConstructor = vi.fn(function BlobMock(parts) {
      const blob = { parts };
      createdBlobs.push(blob);
      return blob;
    });
    globalThis.Blob = blobConstructor;
    Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: () => 'blob:decisions' });
    Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    render(<App />);

    const cards = await screen.findAllByTestId('recommendation-card');
    fireEvent.click(within(cards[0]).getByRole('button', { name: 'Approve' }));
    fireEvent.click(within(cards[1]).getByRole('button', { name: 'Reject' }));
    fireEvent.click(within(cards[2]).getByRole('button', { name: 'Later' }));
    await within(cards[2]).findByText(/Decision: Later/);
    fireEvent.click(screen.getByRole('button', { name: 'Export Decisions (CSV)' }));

    const csv = createdBlobs[0].parts[0];
    expect(csv).toContain('Market,KPI Revenue,KPI Spend,KPI ROI,KPI Conversions');
    expect(csv).toContain('China,200,100,100,4');
    expect(csv).toContain('China Scale Search');
    expect(csv).toContain(',Approved,');
    expect(csv).toContain(',Rejected,');
    expect(csv).toContain(',Later,');
    expect(csv).toContain(',Pending,');
  });

  it('shows a clear generation error and retries without breaking the strategy panel', async () => {
    getRecommendations
      .mockRejectedValueOnce(new Error('provider timeout'))
      .mockImplementationOnce(async (analysis) => ({
        recommendations: makeRecommendations(analysis),
      }));
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Failed to generate recommendations',
    );
    expect(screen.queryByTestId('recommendation-card')).toBeNull();
    expect(screen.getByRole('complementary', { name: 'Market strategy and budget for China' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry Generation' }));
    expect(await screen.findAllByTestId('recommendation-card')).toHaveLength(4);
    expect(getRecommendations).toHaveBeenCalledTimes(2);
  });

  it('retries a failed ICP request with the same market analysis', async () => {
    generateMarketIcpProfile
      .mockRejectedValueOnce(new Error('ICP generation failed, please retry'))
      .mockImplementationOnce(async ({ market, analysis }) => ({
        success: true,
        status: 'generated',
        market,
        who: {
          age_band: 'Not available in provided data',
          motivation: 'Not available in provided data',
          occasion: 'Not available in provided data',
          evidence: 'Based on: Search',
        },
        behaviour: 'Not available in provided data',
        best_channels: [{ channel: 'Search', why: 'Not available in provided data' }],
        what_not_to_do: [
          'Not available in provided data',
          'Not available in provided data',
          'Not available in provided data',
        ],
        sourceAnalysisId: analysis.client_analysis_id,
      }));
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'ICP generation failed, please retry',
    );
    const retry = screen.getByRole('button', { name: 'Retry ICP' });
    fireEvent.click(retry);

    expect(await screen.findByRole('heading', { name: 'Best Channels' })).toBeTruthy();
    expect(generateMarketIcpProfile).toHaveBeenCalledTimes(2);
    expect(generateMarketIcpProfile.mock.calls[0][0]).toEqual(
      generateMarketIcpProfile.mock.calls[1][0],
    );
  });

  it('saves decisions once, redirects to history, and retains the saved indicator on return', async () => {
    render(<App />);
    const card = (await screen.findAllByTestId('recommendation-card'))[0];
    fireEvent.click(within(card).getByRole('button', { name: 'Approve' }));
    await within(card).findByRole('button', { name: 'Approved' });
    fireEvent.click(screen.getByRole('button', { name: 'Save to Analysis History' }));

    expect(
      await screen.findByRole('heading', { name: 'Analysis History' }, { timeout: 10000 }),
    ).toBeTruthy();
    const savedHistory = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    expect(savedHistory).toHaveLength(2);
    expect(savedHistory.find((entry) => entry.id === 'china-analysis')).toMatchObject({
      recommendationsSavedAt: expect.any(String),
      recommendationStatuses: { 'China-rec-1': 'approved' },
      analysis: {
        recommendation_statuses: { 'China-rec-1': 'approved' },
        recommendations: expect.any(Array),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: '3. Strategic Recommendations' }));
    const savedButton = await screen.findByRole('button', { name: 'Saved to Analysis History' });
    expect(savedButton.disabled).toBe(true);
    expect(JSON.parse(localStorage.getItem('analysisHistory:demo-user'))).toHaveLength(2);
  });
});
