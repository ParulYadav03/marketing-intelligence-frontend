// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { analyzeFile } from '../../src/services/api';

vi.mock('../../src/services/api', () => ({
  analyzeFile: vi.fn(),
  getAnalysisHistory: vi.fn(async () => ({ analyses: [] })),
  getRecommendationStatuses: vi.fn(async () => ({ statuses: {} })),
  saveRecommendationStatus: vi.fn(async () => ({ success: true, saved: true })),
  getRecommendations: vi.fn(async () => ({
    recommendations: [
      {
        id: 'rec-1',
        title: 'Review Search',
        channel: 'Search',
        priority: 'High',
        effort: 'Low',
        spend: 100,
        revenue: 200,
        action: 'Review Search campaign performance.',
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
      motivation: `${market} market motivation.`,
      occasion: 'Strategic hypothesis based on the market context.',
      evidence: 'Based on: Search',
    },
    behaviour: 'Evidence-grounded behavior for the selected market.',
    best_channels: [{ channel: 'Search', why: 'Supported by the supplied analysis.' }],
    what_not_to_do: ['Avoid discounts.', 'Avoid mass ads.', 'Avoid untargeted outreach.'],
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

function makeCsvFile(name, spend, revenue) {
  const content =
    'date,campaign,channel,spend,revenue,clicks,conversions,impressions\n' +
    `2026-04-01,Campaign,Search,${spend},${revenue},20,4,1000`;
  const file = new File([content], name, { type: 'text/csv' });
  Object.defineProperty(file, 'text', { value: async () => content });
  return file;
}

function makeAnalysis(file) {
  const totalSpend = file.name === 'second.csv' ? 700 : 100;
  return {
    file_name: file.name,
    kpis: {
      total_spend: totalSpend,
      total_revenue: totalSpend * 2,
      total_conversions: 4,
      total_clicks: 20,
      total_impressions: 1000,
      roi: 100,
      ctr: 2,
    },
    channel_breakdown: [
      { channel: 'Search', spend: totalSpend, revenue: totalSpend * 2, roi: 100, clicks: 20 },
    ],
    daily_trend: [
      { date: '2026-04-01', spend: totalSpend, revenue: totalSpend * 2, conversions: 4 },
    ],
    top_campaigns: [
      { campaign: 'Campaign', channel: 'Search', spend: totalSpend, revenue: totalSpend * 2, roi: 100 },
    ],
    insights_text: ['Search campaign performance is ready.'],
  };
}

describe('consecutive new-analysis flow', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    analyzeFile.mockImplementation(async (file) => makeAnalysis(file));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.clearAllMocks();
  });

  it('finishes a second analysis with a different CSV after Start New Analysis', async () => {
    const { container } = render(<App />);

    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'Chile' },
    });
    expect(screen.getByLabelText('Target Market').value).toBe('Chile');
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [makeCsvFile('first.csv', 100, 200)] },
    });
    await screen.findByText('Validated & Ready to Analyze');
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Performance' }));

    await screen.findByRole('heading', { name: /Performance Insights —/ }, { timeout: 4000 });
    expect(screen.getByText('first.csv')).toBeTruthy();
    expect(analyzeFile).toHaveBeenCalledWith(expect.any(File), { market: 'Chile' });

    fireEvent.click(screen.getByRole('button', { name: '3. Recommendations' }));
    await screen.findByText('Review Search');
    fireEvent.click(screen.getByRole('button', { name: 'Start New Analysis' }));

    await screen.findByText('Configure Market & Campaign Dataset');
    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'Chile' },
    });
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [makeCsvFile('second.csv', 700, 1400)] },
    });
    await screen.findByText(/second\.csv/);
    await screen.findByText('Validated & Ready to Analyze');
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Performance' }));

    await screen.findByRole('heading', { name: /Performance Insights —/ }, { timeout: 4000 });
    expect(screen.getByText('second.csv')).toBeTruthy();
    const spendLabel = screen.getByText('Total Spend');
    expect(within(spendLabel.closest('article')).getByText('$700.00')).toBeTruthy();
    expect(analyzeFile.mock.calls.map(([file]) => file.name)).toEqual(['first.csv', 'second.csv']);
  });

  it('starts without a market, shows flags, and updates the sidebar after selection', () => {
    render(<App />);

    const marketSelect = screen.getByLabelText('Target Market');
    expect(marketSelect.value).toBe('');
    expect(screen.getByText('No market selected', { selector: 'span' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'China flag' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'United Kingdom flag' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Chile flag' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'United States flag' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use Sample Synthetic Dataset' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Select United States market' }));

    expect(marketSelect.value).toBe('United States');
    expect(within(screen.getByRole('complementary')).getByText('United States', { selector: 'span' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use Sample Synthetic Dataset' }).disabled).toBe(false);
  });

  it('saves an analysis to history and reopens it with its market and KPIs', async () => {
    const { container } = render(<App />);
    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'United Kingdom (London)' },
    });
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [makeCsvFile('history.csv', 300, 600)] },
    });
    await screen.findByText('Validated & Ready to Analyze');
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Performance' }));

    await screen.findByRole('heading', { name: /Performance Insights —/ }, { timeout: 4000 });
    const history = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      market: 'United Kingdom (London)',
      fileName: 'history.csv',
      analysis: { kpis: { total_spend: 100 } },
    });

    fireEvent.click(screen.getByRole('button', { name: /Analysis History/ }));
    expect(await screen.findByRole('heading', { name: 'Analysis History & Comparison' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Analysis History/ }).getAttribute('aria-current')).toBe('page');
    const topBar = screen.getByRole('banner');
    expect(within(topBar).queryByRole('button', { name: /history|comparison/i })).toBeNull();
    expect(topBar.textContent).not.toMatch(/history|comparison/i);
    fireEvent.click(screen.getByRole('button', { name: 'Reopen Analysis' }));

    expect(screen.getByLabelText('Target Market').value).toBe('United Kingdom (London)');
    expect(screen.getByRole('heading', { name: /Performance Insights —/ })).toBeTruthy();
    expect(screen.getByText('history.csv')).toBeTruthy();
  });

  it('shows market summaries and compares two saved analyses from the history screen', async () => {
    localStorage.setItem('analysisHistory:demo-user', JSON.stringify([
      {
        id: 'china-session',
        market: 'China',
        fileName: 'china.csv',
        createdAt: '2026-04-02T10:00:00.000Z',
        analysis: {
          kpis: { total_spend: 100, total_revenue: 200, total_conversions: 5, roi: 100 },
          channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 200, roi: 100 }],
        },
      },
      {
        id: 'chile-session',
        market: 'Chile',
        fileName: 'chile.csv',
        createdAt: '2026-04-01T10:00:00.000Z',
        analysis: {
          kpis: { total_spend: 200, total_revenue: 500, total_conversions: 10, roi: 150 },
          channel_breakdown: [{ channel: 'Social', spend: 200, revenue: 500, roi: 150 }],
        },
      },
    ]));
    window.history.replaceState({}, '', '/history');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Analysis History & Comparison' })).toBeTruthy();
    expect(screen.getByText('Cross-market performance comparison')).toBeTruthy();
    expect(screen.getAllByText('No saved analysis for this market.')).toHaveLength(2);
    expect(screen.getAllByRole('img', { name: 'Chile flag' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /4\. Analysis History/ }).getAttribute('aria-current')).toBe('page');
    const topBar = screen.getByRole('banner');
    expect(within(topBar).queryByRole('button', { name: /history|comparison/i })).toBeNull();
    expect(topBar.textContent).not.toMatch(/history|comparison/i);

    const compareButtons = screen.getAllByRole('button', { name: 'Compare' });
    fireEvent.click(compareButtons[0]);
    fireEvent.click(compareButtons[1]);
    const compareAction = screen.getByRole('button', { name: 'Compare Selected Markets' });
    expect(compareAction.disabled).toBe(false);
    fireEvent.click(compareAction);

    const comparison = await screen.findByRole('region', { name: 'Analysis comparison' });
    expect(within(comparison).getByText('Revenue')).toBeTruthy();
    expect(within(comparison).getByText('+300')).toBeTruthy();
    expect(within(comparison).getAllByText('N/A')).toHaveLength(6);
  });

});
