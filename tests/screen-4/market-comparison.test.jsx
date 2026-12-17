// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import MarketComparison from '../../src/components/MarketComparison';
import {
  askQuestion,
  checkAiHealth,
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
  checkAiHealth: vi.fn(),
  deleteAnalysis: vi.fn(async () => ({ success: true })),
  generateMarketIcpProfile: vi.fn(),
  getAnalysisHistory: vi.fn(),
  getRecommendationStatuses: vi.fn(),
  getRecommendations: vi.fn(),
  getSampleInsights: vi.fn(),
  saveRecommendationStatus: vi.fn(async () => ({ success: true })),
}));

vi.mock('../../src/services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

vi.mock('../../src/services/supabaseDb', () => ({
  getLatestAnalysisFromDb: vi.fn(async () => null),
  saveAnalysisToDb: vi.fn(async () => ({})),
}));

function makeAnalysis({
  id = 'china-analysis',
  market = 'China',
  fileName = 'china.csv',
  spend = 100,
  revenue = 250,
  roi = 999,
  conversions = 12,
  clicks = 40,
  impressions = 400,
} = {}) {
  return {
    client_analysis_id: id,
    market,
    file_name: fileName,
    kpis: {
      total_spend: spend,
      total_revenue: revenue,
      roi,
      total_conversions: conversions,
      total_clicks: clicks,
      total_impressions: impressions,
    },
    channel_breakdown: [],
  };
}

function historyEntry(analysis) {
  return {
    id: analysis.client_analysis_id,
    market: analysis.market,
    fileName: analysis.file_name,
    createdAt: '2026-12-01T10:00:00.000Z',
    analysis,
  };
}

function seedComparison(entries, route = '/market-comparison') {
  localStorage.clear();
  localStorage.setItem('selectedMarket:demo-user', 'China');
  if (entries.length) localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(entries[0].analysis));
  localStorage.setItem('analysisHistory:demo-user', JSON.stringify(entries));
  window.history.replaceState({}, '', route);
}

function comparisonEntries() {
  return [
    historyEntry(makeAnalysis()),
    historyEntry(makeAnalysis({
      id: 'chile-analysis',
      market: 'Chile',
      fileName: 'chile.csv',
      spend: 200,
      revenue: 300,
      roi: 12,
      conversions: 8,
      clicks: 20,
      impressions: 200,
    })),
    historyEntry(makeAnalysis({
      id: 'uk-analysis',
      market: 'United Kingdom (London)',
      fileName: 'uk.csv',
      spend: 50,
      revenue: 150,
      roi: 0,
      conversions: 5,
      clicks: 10,
      impressions: 100,
    })),
    historyEntry(makeAnalysis({
      id: 'us-analysis',
      market: 'United States',
      fileName: 'us.csv',
      spend: 80,
      revenue: 100,
      roi: 0,
      conversions: 3,
      clicks: 6,
      impressions: 60,
    })),
    historyEntry(makeAnalysis({
      id: 'japan-analysis',
      market: 'Japan',
      fileName: 'japan.csv',
      spend: 10,
      revenue: 30,
      roi: 0,
    })),
  ];
}

function selectSavedAnalysis(slot, market, fileName, optionIndex = 0) {
  const select = screen.getByRole('combobox', { name: `Saved analysis ${slot}` });
  const options = Array.from(select.options).filter((option) =>
    option.textContent.startsWith(`${market} · ${fileName}`),
  );
  if (!options[optionIndex]) throw new Error(`Missing saved analysis option for ${market} (${fileName})`);
  fireEvent.change(select, { target: { value: options[optionIndex].value } });
}

function historyCard(history, fileName) {
  const section = screen.getByText(/Select 2-3 saved analyses/).closest('section');
  return within(section).getAllByRole('article').find((card) => card.textContent.includes(fileName));
}

describe('Screen 4 - Market Comparison', () => {
  beforeEach(() => {
    seedComparison(comparisonEntries().slice(0, 2));
    vi.clearAllMocks();
    getAnalysisHistory.mockResolvedValue({ analyses: [] });
    askQuestion.mockImplementation(async (_question, { analysis }) => ({
      answer: analysis.comparison.entries
        .map(({ market, kpis }) => `${market}: revenue $${kpis.revenue}, ROI ${kpis.roi}%.`)
        .join(' '),
    }));
    checkAiHealth.mockResolvedValue({ status: 'ok', ai_available: true });
    getRecommendationStatuses.mockResolvedValue({ statuses: {} });
    getRecommendations.mockResolvedValue({ recommendations: [] });
    generateMarketIcpProfile.mockResolvedValue({
      status: 'insufficient_data',
      message: 'No audience evidence is available.',
    });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('blocks selecting the same market, filename, and metrics twice', () => {
    const first = historyEntry(makeAnalysis({
      id: 'china-sample-one',
      fileName: 'sample-data.csv',
      spend: 10572.54,
      revenue: 36729.3,
      conversions: 401,
    }));
    const duplicate = historyEntry(makeAnalysis({
      id: 'china-sample-two',
      fileName: 'sample-data.csv',
      spend: 10572.54,
      revenue: 36729.3,
      conversions: 401,
    }));
    render(<MarketComparison analyses={[first, duplicate]} />);

    selectSavedAnalysis(1, 'China', 'sample-data.csv');
    selectSavedAnalysis(2, 'China', 'sample-data.csv', 1);

    expect(screen.getByRole('alert').textContent).toContain(
      'These are the same analyses, comparison will show no difference',
    );
    expect(screen.getByText('Select at least 2 analyses to compare')).toBeTruthy();
    expect(screen.queryByTestId('comparison-chart')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows a blocking empty state when duplicate analyses are already pinned to comparison', () => {
    const first = historyEntry(makeAnalysis({
      id: 'china-sample-one',
      fileName: 'sample-data.csv',
      spend: 10572.54,
      revenue: 36729.3,
      conversions: 401,
    }));
    const duplicate = historyEntry(makeAnalysis({
      id: 'china-sample-two',
      fileName: 'sample-data.csv',
      spend: 10572.54,
      revenue: 36729.3,
      conversions: 401,
    }));
    const onHistory = vi.fn();
    render(
      <MarketComparison
        analyses={[first, duplicate]}
        initialAnalyses={[first, duplicate]}
        onHistory={onHistory}
      />,
    );

    expect(screen.getByText('These are the same analyses, comparison will show no difference')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Market performance cards' })).toBeNull();
    expect(screen.queryByTestId('comparison-chart')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to History' }));
    expect(onHistory).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });

  it('requires two saved analyses before rendering the chart or KPI matrix', async () => {
    seedComparison(comparisonEntries().slice(0, 2));
    render(<App />);

    expect(await screen.findByText('Select at least 2 analyses to compare')).toBeTruthy();
    expect(screen.queryByTestId('comparison-chart')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();

    selectSavedAnalysis(1, 'China', 'china.csv');
    expect(screen.getByText('Select at least 2 analyses to compare')).toBeTruthy();
    expect(screen.queryByTestId('comparison-chart')).toBeNull();

    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect(await screen.findByTestId('comparison-chart')).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('Spend');
  });

  it('shows only saved sessions, limits selection to three, and returns to the prompt below two', async () => {
    seedComparison(comparisonEntries());
    render(<App />);

    expect(screen.getAllByRole('option', { name: /Japan · japan.csv/ }).length).toBeGreaterThan(0);
    expect(screen.getByText('Select 2 or 3 analyses to compare. You can compare up to 3 at a time.')).toBeTruthy();
    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    selectSavedAnalysis(3, 'United Kingdom (London)', 'uk.csv');
    expect(await screen.findByTestId('comparison-chart')).toBeTruthy();
    expect(screen.getAllByLabelText(/^Saved analysis /)).toHaveLength(3);
    expect(screen.getByText('3 of 3 selected')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved analysis 1' }), { target: { value: '' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved analysis 2' }), { target: { value: '' } });
    expect(screen.getByText('1 of 3 selected')).toBeTruthy();
    expect(screen.getByText('Select at least 2 analyses to compare')).toBeTruthy();
    expect(screen.queryByTestId('comparison-chart')).toBeNull();
  });

  it('derives ROI from revenue and spend and marks only the best finite ROI', async () => {
    const entries = [
      historyEntry(makeAnalysis({ spend: 100, revenue: 250, roi: -999 })),
      historyEntry(makeAnalysis({
        id: 'chile-zero-spend',
        market: 'Chile',
        fileName: 'chile-zero.csv',
        spend: 0,
        revenue: 60,
        roi: Infinity,
      })),
    ];
    seedComparison(entries);
    render(<App />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile-zero.csv');
    expect(await screen.findByTestId('comparison-chart')).toBeTruthy();

    const roiRow = within(screen.getByRole('table')).getByRole('row', { name: /^ROI/ });
    expect(roiRow.textContent).toContain('150.0%');
    expect(roiRow.textContent).toContain('N/A');
    expect(screen.queryByRole('region', { name: 'Market performance cards' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Best & Worst Campaign / Channel' })).toBeNull();
    expect(screen.getByRole('table').textContent).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('keeps chart and matrix values tied to selected analysis data without inventing markets', async () => {
    const entries = comparisonEntries().slice(0, 2);
    entries[1].analysis.kpis.total_spend = undefined;
    entries[1].analysis.kpis.total_revenue = undefined;
    entries[1].analysis.channel_breakdown = [];
    seedComparison(entries);
    render(<App />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    const chart = await screen.findByTestId('comparison-chart');
    expect(screen.getByTestId('comparison-chart-data').textContent).toContain(
      'China · china.csv: revenue $250.00, spend $100.00',
    );
    expect(screen.getByTestId('comparison-chart-data').textContent).toContain(
      'Chile · chile.csv: revenue N/A, spend N/A',
    );
    expect(screen.getByRole('table').textContent).toContain('N/A');
    expect(screen.queryByRole('option', { name: /Japan · japan.csv/ })).toBeNull();
    expect(chart).toBeTruthy();
  });

  it('shows selected-market synthesis, verifies numeric claims, and offers retry on LLM failure', async () => {
    const entries = comparisonEntries().slice(0, 3);
    seedComparison(entries);
    askQuestion.mockRejectedValueOnce(new Error('backend unavailable'));
    render(<App />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect((await screen.findByRole('alert')).textContent).toContain('AI insight could not be loaded. Please retry.');
    expect(screen.queryByText(/Japan/)).toBeNull();
    expect(screen.getByTestId('overall-winner')).toBeTruthy();
    expect(screen.getByRole('table')).toBeTruthy();
    const [prompt, context] = askQuestion.mock.calls[0];
    expect(prompt).toContain('Only use numbers from the PROVIDED comparison JSON. Do NOT calculate new numbers.');
    expect(prompt).toContain('Do NOT mix totals with campaign/channel numbers.');
    expect(prompt).toContain("If a number is not in provided JSON, say 'Not available in provided data', do NOT guess.");
    expect(prompt).toContain("If winner is 'tie', say it is a tie, do NOT pick one as winner.");
    expect(prompt).toContain('If winner is null, say winner cannot be determined and explain why.');
    expect(context.analysis.comparison.overallWinner).toBe('china-analysis');
    expect(context.analysis.comparison.deltas.find((delta) => delta.metric === 'roi')?.vsWinner).toBe('+100%');
    expect(context.analysis.comparison.metricWinners).toMatchObject({ roi: 'china-analysis' });
    expect(context.analysis.comparison.entries[0]).toEqual(expect.objectContaining({
      id: 'china-analysis',
      market: 'China',
      kpis: expect.objectContaining({ revenue: 250, roi: 150 }),
    }));
    expect(context.analysis.comparison.entries[0]).not.toHaveProperty('rows');
    expect(context.analysis).toHaveProperty('campaign_breakdown');
    expect(context.analysis).toHaveProperty('channel_breakdown');
    expect(context.analysis).toHaveProperty('delta_totals');

    askQuestion.mockImplementationOnce(async (_question, { analysis }) => ({
      answer: analysis.comparison.entries
        .map(({ market, kpis }) => `${market} returned $${kpis.revenue} at ${kpis.roi}% ROI.`)
        .join(' '),
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Retry AI Insight' }));
    expect(await screen.findByText(/China returned \$250 at 150% ROI/)).toBeTruthy();
    expect(screen.getByText(/Chile returned \$300 at 50% ROI/)).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'AI Insight' })).queryByText(/United Kingdom/)).toBeNull();
    expect(askQuestion).toHaveBeenCalledTimes(2);
  });

  it('shows a verification error and retries if synthesis invents a number', async () => {
    seedComparison(comparisonEntries().slice(0, 2));
    askQuestion
      .mockResolvedValueOnce({ answer: 'China revenue $999999; Chile revenue $300.' })
      .mockImplementationOnce(async (_question, { analysis }) => ({
        answer: analysis.comparison.entries.map(({ market, kpis }) => `${market} revenue $${kpis.revenue}.`).join(' '),
      }));
    render(<App />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect((await screen.findByRole('alert')).textContent).toContain('AI insight could not be loaded. Please retry.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry AI Insight' }));
    expect(await screen.findByText(/China revenue \$250/)).toBeTruthy();
    expect(screen.getByText(/Chile revenue \$300/)).toBeTruthy();
  });

  it('rejects synthesis that mentions an unselected saved market', async () => {
    seedComparison(comparisonEntries());
    askQuestion.mockResolvedValueOnce({
      answer: 'China and Chile are compared; Japan leads the performance results.',
    });
    render(<App />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect((await screen.findByRole('alert')).textContent).toContain('AI insight could not be loaded. Please retry.');
    fireEvent.click(screen.getByRole('button', { name: 'Retry AI Insight' }));
    const synthesis = within(screen.getByRole('region', { name: 'AI Insight' }));
    expect(await synthesis.findByText(/China: revenue \$250, ROI 150%/)).toBeTruthy();
    expect(synthesis.queryByText(/Japan/)).toBeNull();
  });

  it('exports selected KPIs and marks the top ROI analysis in CSV', async () => {
    const originalCreateObjectURL = window.URL.createObjectURL;
    const originalRevokeObjectURL = window.URL.revokeObjectURL;
    const createObjectURL = vi.fn(() => 'blob:comparison');
    Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const blobConstructor = vi.fn(function (parts) {
      this.parts = parts;
    });
    const originalBlob = globalThis.Blob;
    globalThis.Blob = blobConstructor;

    try {
      seedComparison(comparisonEntries().slice(0, 2));
      render(<App />);
      selectSavedAnalysis(1, 'China', 'china.csv');
      selectSavedAnalysis(2, 'Chile', 'chile.csv');
      await screen.findByTestId('comparison-chart');
      fireEvent.click(screen.getByRole('button', { name: 'Export Comparison (CSV)' }));

      expect(createObjectURL).toHaveBeenCalled();
      const csv = blobConstructor.mock.instances[0].parts[0];
      expect(csv).toContain('Spend,100,200');
      expect(csv).toContain('Revenue,250,300');
      expect(csv).toContain('ROI,150,50');
      expect(csv).toContain('Clicks,40,20');
      expect(csv).toContain('Impressions,400,200');
      expect(csv).toContain('Delta (vs Winner)');
      expect(csv).toContain('Overall Winner');
      expect(csv).toContain('Winner,');
      expect(csv).toContain('ROI,150,50,+100%,China');
    } finally {
      globalThis.Blob = originalBlob;
      if (originalCreateObjectURL === undefined) delete window.URL.createObjectURL;
      else Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL });
      if (originalRevokeObjectURL === undefined) delete window.URL.revokeObjectURL;
      else Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL });
    }
  });

  it('exports N/A for missing metrics and includes winner and delta columns', async () => {
    const originalCreateObjectURL = window.URL.createObjectURL;
    const originalRevokeObjectURL = window.URL.revokeObjectURL;
    Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:comparison') });
    Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const blobConstructor = vi.fn(function (parts) {
      this.parts = parts;
    });
    const originalBlob = globalThis.Blob;
    globalThis.Blob = blobConstructor;

    try {
      const entries = comparisonEntries().slice(0, 2);
      entries[1].analysis.kpis.total_spend = undefined;
      entries[1].analysis.kpis.total_revenue = undefined;
      entries[1].analysis.kpis.total_clicks = undefined;
      seedComparison(entries);
      render(<App />);
      selectSavedAnalysis(1, 'China', 'china.csv');
      selectSavedAnalysis(2, 'Chile', 'chile.csv');
      await screen.findByTestId('comparison-chart');
      fireEvent.click(screen.getByRole('button', { name: 'Export Comparison (CSV)' }));

      const csv = blobConstructor.mock.instances[0].parts[0];
      expect(csv).toContain('Metric,');
      expect(csv).toContain('Delta (vs Winner)');
      expect(csv).toContain('Spend,100,N/A');
      expect(csv).toContain('Revenue,250,N/A');
      expect(csv).toContain('ROI,150,N/A');
      expect(csv).toContain('Overall Winner');
      expect(csv).toContain('Winner');
      expect(csv).not.toContain('undefined');
    } finally {
      globalThis.Blob = originalBlob;
      if (originalCreateObjectURL === undefined) delete window.URL.createObjectURL;
      else Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL });
      if (originalRevokeObjectURL === undefined) delete window.URL.revokeObjectURL;
      else Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL });
    }
  });

  it('returns the same deterministic winner from History and standalone MarketComparison', async () => {
    const entries = comparisonEntries().slice(0, 3);
    seedComparison(entries, '/history');
    const { unmount } = render(<App />);

    const history = screen.getByLabelText('Analysis history');
    fireEvent.click(historyCard(history, 'china.csv').querySelector('button[aria-pressed="false"]'));
    fireEvent.click(historyCard(history, 'uk.csv').querySelector('button[aria-pressed="false"]'));
    fireEvent.click(screen.getByRole('button', { name: /Compare Selected \(2\)/ }));
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'UK is performing best - 200% ROI vs China 150% (+50% better)',
    );
    unmount();
    cleanup();

    render(<MarketComparison analyses={entries} />);
    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'United Kingdom (London)', 'uk.csv');
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'UK is performing best - 200% ROI vs China 150% (+50% better)',
    );
  });

  it('supports the History to Comparison flow and syncs deselection back to History', async () => {
    const entries = comparisonEntries().slice(0, 2);
    seedComparison(entries, '/history');
    render(<App />);

    const history = screen.getByLabelText('Analysis history');
    fireEvent.click(historyCard(history, 'china.csv').querySelector('button[aria-pressed="false"]'));
    fireEvent.click(historyCard(history, 'chile.csv').querySelector('button[aria-pressed="false"]'));
    fireEvent.click(screen.getByRole('button', { name: /Compare Selected \(2\)/ }));

    expect(await screen.findByRole('heading', { name: 'Analysis Comparison' })).toBeTruthy();
    expect(await screen.findByTestId('comparison-chart')).toBeTruthy();
    expect(screen.getByTestId('overall-winner-reason').textContent).toBe(
      'China is performing best - 150% ROI vs Chile 50% (+100% better)',
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Saved analysis 1' }), { target: { value: '' } });
    expect(screen.getByText('1 of 3 selected')).toBeTruthy();
    expect(screen.getByText('Select at least 2 analyses to compare')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Analysis History' }));
    expect(await screen.findByRole('heading', { name: 'Analysis History' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Compare Selected \(1\)/ }).disabled).toBe(true);
  });
});
