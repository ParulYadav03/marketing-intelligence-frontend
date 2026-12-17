// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MarketComparison from '../../src/components/MarketComparison';

function makeAnalysis({
  id = 'china-analysis',
  market = 'China',
  fileName = 'china.csv',
  spend = 100,
  revenue = 250,
  conversions = 12,
  clicks = 40,
  impressions = 400,
} = {}) {
  return {
    id,
    market,
    fileName,
    createdAt: '2026-12-01T10:00:00.000Z',
    normalized: {
      kpis: { totalSpend: spend, totalRevenue: revenue, roi: -999, conversions, clicks, impressions },
      weeklyTrend: [],
    },
  };
}

describe('MarketComparison', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('does not render a comparison until at least two saved analyses are selected', () => {
    render(<MarketComparison analyses={[
      makeAnalysis(),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
    ]} />);

    expect(screen.getByText('Select at least 2 analyses to compare')).toBeTruthy();
    expect(screen.queryByTestId('comparison-chart')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    expect(screen.getByText('Select at least 2 analyses to compare')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    expect(screen.getByTestId('comparison-chart')).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('Impressions');
  });

  it('derives ROI from spend and revenue and tags only the best analysis', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis(),
      makeAnalysis({ id: 'chile-zero', market: 'Chile', fileName: 'chile.csv', spend: 0, revenue: 10 }),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    const cards = await screen.findByRole('region', { name: 'Market performance cards' });
    expect(within(cards).getByRole('button', { name: 'Open China analysis china.csv' }).textContent).toContain('150.0%');
    expect(within(cards).getByRole('button', { name: 'Open China analysis china.csv' }).textContent).toContain('TOP ROI');
    expect(within(cards).getByRole('button', { name: 'Open Chile analysis chile.csv' }).textContent).toContain('N/A');
    expect(within(cards).getByRole('button', { name: 'Open Chile analysis chile.csv' }).textContent).not.toContain('TOP ROI');
  });

  it('shows a real 500 synthesis failure with an explicit retry action', async () => {
    const signals = [];
    const onGenerateSynthesis = vi.fn()
      .mockImplementationOnce((_comparison, options) => {
        signals.push(options?.signal);
        return Promise.reject(new Error('Request failed with status code 500'));
      })
      .mockImplementationOnce((_comparison, options) => {
        signals.push(options?.signal);
        return Promise.resolve('China and Chile comparisons use saved figures only.');
      });
    render(
      <MarketComparison
        analyses={[
          makeAnalysis(),
          makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv', spend: 200, revenue: 300 }),
        ]}
        onGenerateSynthesis={onGenerateSynthesis}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    expect((await screen.findByRole('alert')).textContent).toContain('AI insight could not be loaded. Please retry.');
    expect(screen.getByTestId('overall-winner')).toBeTruthy();
    expect(screen.getByRole('table')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry AI Insight' }));
    expect(await screen.findByText('China and Chile comparisons use saved figures only.')).toBeTruthy();
    expect(onGenerateSynthesis).toHaveBeenCalledTimes(2);
    expect(onGenerateSynthesis.mock.calls[0][0]).toMatchObject({
      overallWinner: 'china-analysis',
      status: 'ok',
    });
    expect(signals).toHaveLength(2);
    expect(signals[0]).toBeInstanceOf(AbortSignal);
    expect(signals[1]).toBeInstanceOf(AbortSignal);
    expect(signals[1]).not.toBe(signals[0]);
    expect(signals[0].aborted).toBe(false);
  });

  it('requests the same comparison only once across StrictMode and re-renders', async () => {
    const entries = [
      makeAnalysis(),
      makeAnalysis({ id: 'uk-analysis', market: 'United Kingdom (London)', fileName: 'uk.csv', spend: 100, revenue: 469 }),
    ];
    const onGenerateSynthesis = vi.fn().mockResolvedValue('Grounded comparison insight.');
    const { rerender } = render(
      <StrictMode>
        <MarketComparison
          analyses={entries}
          initialAnalyses={entries}
          onGenerateSynthesis={onGenerateSynthesis}
        />
      </StrictMode>,
    );

    expect(await screen.findByText('Grounded comparison insight.')).toBeTruthy();
    expect(onGenerateSynthesis).toHaveBeenCalledTimes(1);

    rerender(
      <StrictMode>
        <MarketComparison
          analyses={entries.map((entry) => ({
            ...entry,
            normalized: { ...entry.normalized, kpis: { ...entry.normalized.kpis } },
          }))}
          initialAnalyses={entries}
          onGenerateSynthesis={() => Promise.resolve('Should not be requested again.')}
        />
      </StrictMode>,
    );

    await waitFor(() => expect(onGenerateSynthesis).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Grounded comparison insight.')).toBeTruthy();
  });

  it('aborts the previous request on selection change without showing an error while the new request loads', async () => {
    let resolveSecondRequest;
    const abortEvents = [];
    const onGenerateSynthesis = vi.fn((comparison, { signal } = {}) => {
      if (comparison.entries.length === 2) {
        return new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            abortEvents.push(true);
            const error = new Error('canceled');
            error.name = 'AbortError';
            reject(error);
          });
        });
      }
      return new Promise((resolve) => {
        resolveSecondRequest = resolve;
      });
    });

    render(
      <MarketComparison
        analyses={[
          makeAnalysis(),
          makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv', spend: 200, revenue: 300 }),
          makeAnalysis({ id: 'uk-analysis', market: 'United Kingdom (London)', fileName: 'uk.csv', spend: 100, revenue: 469 }),
        ]}
        onGenerateSynthesis={onGenerateSynthesis}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    expect(screen.getByText('AMIA is preparing the comparison insight...')).toBeTruthy();
    await waitFor(() => expect(onGenerateSynthesis).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for United Kingdom (London) (uk.csv)' }));
    await waitFor(() => expect(abortEvents).toHaveLength(1));
    await waitFor(() => expect(onGenerateSynthesis).toHaveBeenCalledTimes(2));
    expect(screen.getByText('AMIA is preparing the comparison insight...')).toBeTruthy();
    expect(screen.queryByText('AI insight could not be loaded. Please retry.')).toBeNull();
    expect(screen.getByTestId('overall-winner')).toBeTruthy();
    expect(screen.getByRole('table')).toBeTruthy();

    await act(async () => {
      resolveSecondRequest('Three-market comparison insight.');
    });
    expect(await screen.findByText('Three-market comparison insight.')).toBeTruthy();
    expect(screen.queryByText('AI insight could not be loaded. Please retry.')).toBeNull();
    expect(onGenerateSynthesis).toHaveBeenCalledTimes(2);
  });

  it('shows the deterministic winner and ratio-based delta for the selected pair', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ spend: 100, revenue: 250 }),
      makeAnalysis({ id: 'uk-analysis', market: 'United Kingdom (London)', fileName: 'uk.csv', spend: 100, revenue: 469 }),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for United Kingdom (London) (uk.csv)' }));
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'UK is performing best - 369% ROI vs China 150% (+219% better)',
    );
    expect(screen.getByText('Currency differs - compare ratios, not absolute values')).toBeTruthy();
  });

  it('renders a neutral tie state without a TOP ROI badge', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ spend: 100, revenue: 250 }),
      makeAnalysis({ id: 'uk-analysis', market: 'United Kingdom (London)', fileName: 'uk.csv', spend: 200, revenue: 500 }),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for United Kingdom (London) (uk.csv)' }));
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'Tie - Both have 150% ROI',
    );
    const cards = screen.getByRole('region', { name: 'Market performance cards' });
    expect(cards.textContent).not.toContain('TOP ROI');
    expect(screen.getByRole('table').textContent).toContain('Tie');
  });

  it('shows a neutral cannot-determine state when every ROI is null', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ spend: 0, revenue: 50 }),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv', spend: 0, revenue: 80 }),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'Winner cannot be determined - ROI data missing',
    );
    const cards = screen.getByRole('region', { name: 'Market performance cards' });
    expect(cards.textContent).not.toContain('TOP ROI');
    expect(screen.getByRole('table').textContent).toContain('N/A');
    expect(screen.getByRole('table').textContent).toContain('ROAS');
  });

  it('shows missing clicks as N/A while still comparing other rows', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ clicks: null }),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    const table = await screen.findByRole('table');
    expect(table.textContent).toContain('N/A - Missing clicks data');
    expect(table.textContent).toContain('Conversion Rate');
    expect(table.textContent).toContain('30.0%');
  });

  it('shows date range and row count at the top plus date-range warning', async () => {
    render(<MarketComparison analyses={[
      { ...makeAnalysis(), dateRange: 'Jan 1 - Jan 7', rowsCount: 7 },
      {
        ...makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv', spend: 200, revenue: 300 }),
        dateRange: 'Jan 1 - Jan 30',
        rowsCount: 30,
      },
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    const winner = await screen.findByTestId('overall-winner');
    expect(winner.textContent).toContain('Jan 1 - Jan 7 · 7 rows');
    expect(winner.textContent).toContain('Jan 1 - Jan 30 · 30 rows');
    expect(winner.textContent).toContain('Date ranges differ, compare ratios instead of absolute Spend / Revenue');
  });

  it('does not treat an empty dataset fingerprint as a duplicate', async () => {
    const noData = (id, market, fileName) => ({
      id,
      market,
      fileName,
      normalized: { kpis: {} },
    });
    render(<MarketComparison analyses={[
      noData('empty-china', 'China', 'china.csv'),
      noData('empty-chile', 'Chile', 'chile.csv'),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'Winner cannot be determined - ROI data missing',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows best and worst campaign and channel for each selected analysis', async () => {
    const china = makeAnalysis();
    china.analysis = {
      kpis: { total_spend: 100, total_revenue: 250, total_conversions: 12, total_clicks: 40, total_impressions: 400 },
      campaign_breakdown: [
        { campaign: 'Luxury Search', spend: 100, revenue: 400 },
        { campaign: 'Broad Social', spend: 100, revenue: 80 },
      ],
      channel_breakdown: [
        { channel: 'Search', spend: 100, revenue: 400 },
        { channel: 'Social', spend: 100, revenue: 80 },
      ],
    };
    render(<MarketComparison analyses={[
      china,
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    const section = await screen.findByRole('region', { name: /Best & Worst Campaign/ }).catch(() => null);
    expect(section).toBeTruthy();
    expect(document.body.textContent).toContain('Luxury Search (ROI 300.0%)');
    expect(document.body.textContent).toContain('Broad Social (ROI -20.0%)');
    expect(document.body.textContent).toContain('Search (ROI 300.0%)');
    expect(document.body.textContent).toContain('Social (ROI -20.0%)');
  });
});
