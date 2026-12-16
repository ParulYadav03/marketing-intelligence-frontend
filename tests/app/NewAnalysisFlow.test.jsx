// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { analyzeFile } from '../../src/services/api';

vi.mock('../../src/services/api', () => ({
  analyzeFile: vi.fn(),
  getAnalysisHistory: vi.fn(async () => ({ analyses: [] })),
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
    await screen.findByText('Ready to analyze');
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Data' }));

    await screen.findByText('Performance insights');
    expect(screen.getByText('first.csv')).toBeTruthy();
    expect(analyzeFile).toHaveBeenCalledWith(expect.any(File), { market: 'Chile' });

    fireEvent.click(screen.getByRole('button', { name: 'Next: See AI Recommendations' }));
    await screen.findByText('Review Search');
    fireEvent.click(screen.getByRole('button', { name: 'Start New Analysis' }));

    await screen.findByText('Upload your marketing data');
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [makeCsvFile('second.csv', 700, 1400)] },
    });
    await screen.findByText('Ready to analyze');
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Data' }));

    await screen.findByText('Performance insights');
    expect(screen.getByText('second.csv')).toBeTruthy();
    const spendLabel = screen.getByText('Total Spend');
    expect(within(spendLabel.closest('article')).getByText('$700.00')).toBeTruthy();
    expect(analyzeFile.mock.calls.map(([file]) => file.name)).toEqual(['first.csv', 'second.csv']);
  });

  it('saves an analysis to history and reopens it with its market and KPIs', async () => {
    const { container } = render(<App />);
    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'United Kingdom (London)' },
    });
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [makeCsvFile('history.csv', 300, 600)] },
    });
    await screen.findByText('Ready to analyze');
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Data' }));

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('analysisHistory:demo-user'))).toHaveLength(1);
    });
    const history = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    expect(history[0]).toMatchObject({
      market: 'United Kingdom (London)',
      fileName: 'history.csv',
      analysis: { kpis: { total_spend: 100 } },
    });

    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    const historyRow = screen.getAllByText('history.csv')
      .find((element) => element.closest('tr'))
      .closest('tr');
    fireEvent.click(within(historyRow).getByRole('button', { name: 'Reopen' }));

    expect(screen.getByLabelText('Target Market').value).toBe('United Kingdom (London)');
    expect(screen.getByText('Performance insights')).toBeTruthy();
    expect(screen.getByText('Completed')).toBeTruthy();
  });
});
