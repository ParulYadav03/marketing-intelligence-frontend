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

function selectSavedAnalysis(slot, market, fileName) {
  const select = screen.getByRole('combobox', { name: `Saved analysis ${slot}` });
  const option = Array.from(select.options).find((candidate) =>
    candidate.textContent.startsWith(`${market} · ${fileName}`),
  );
  if (!option) throw new Error(`Missing saved analysis option for ${market} (${fileName})`);
  fireEvent.change(select, { target: { value: option.value } });
}

describe('MarketComparison', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps Ask AMIA and Export together and provides exactly three saved-analysis selectors', () => {
    render(<MarketComparison analyses={[
      makeAnalysis(),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
    ]} />);

    const askButton = screen.getByRole('button', { name: 'Ask AMIA (Chat Closed)' });
    const exportButton = screen.getByRole('button', { name: 'Export Comparison (CSV)' });
    expect(askButton.parentElement).toBe(exportButton.parentElement);
    expect(exportButton.disabled).toBe(true);
    expect(screen.getAllByLabelText(/^Saved analysis /)).toHaveLength(3);
    expect(screen.getByText('Select 2 or 3 analyses to compare. You can compare up to 3 at a time.')).toBeTruthy();
  });

  it('does not render a comparison until at least two saved analyses are selected', () => {
    render(<MarketComparison analyses={[
      makeAnalysis(),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
    ]} />);

    expect(screen.getByText('Select at least 2 analyses to compare')).toBeTruthy();
    expect(screen.queryByTestId('comparison-chart')).toBeNull();
    selectSavedAnalysis(1, 'China', 'china.csv');
    expect(screen.getByText('Select at least 2 analyses to compare')).toBeTruthy();
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect(screen.getByTestId('comparison-chart')).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('Impressions');
  });

  it('derives ROI in the matrix without rendering extra market cards', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis(),
      makeAnalysis({ id: 'chile-zero', market: 'Chile', fileName: 'chile.csv', spend: 0, revenue: 10 }),
    ]} />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    const roiRow = within(await screen.findByRole('table')).getByRole('row', { name: /^ROI/ });
    expect(roiRow.textContent).toContain('150.0%');
    expect(roiRow.textContent).toContain('N/A');
    expect(screen.queryByRole('region', { name: 'Market performance cards' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Best & Worst Campaign / Channel' })).toBeNull();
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

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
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

  it('renders multiline AI synthesis as executive briefing bullets', async () => {
    render(
      <MarketComparison
        analyses={[
          makeAnalysis(),
          makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
        ]}
        onGenerateSynthesis={() => Promise.resolve('Winner evidence.\nNext action.')}
      />,
    );

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    const insight = within(await screen.findByRole('region', { name: 'AI Insight' }));
    expect(await insight.findByText('Winner evidence.')).toBeTruthy();
    expect(insight.getAllByRole('listitem')).toHaveLength(2);
    expect(insight.getByText('Next action.')).toBeTruthy();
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

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect(screen.getByText('AMIA is preparing the comparison insight...')).toBeTruthy();
    await waitFor(() => expect(onGenerateSynthesis).toHaveBeenCalledTimes(1));

    selectSavedAnalysis(3, 'United Kingdom (London)', 'uk.csv');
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

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'United Kingdom (London)', 'uk.csv');
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'UK is performing best - 369% ROI vs China 150% (+219% better)',
    );
    expect(screen.getByText('Currency differs - compare ratios, not absolute values')).toBeTruthy();
  });

  it('renders a neutral tie state in the matrix without extra market cards', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ spend: 100, revenue: 250 }),
      makeAnalysis({ id: 'uk-analysis', market: 'United Kingdom (London)', fileName: 'uk.csv', spend: 200, revenue: 500 }),
    ]} />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'United Kingdom (London)', 'uk.csv');
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'Tie - Both have 150% ROI',
    );
    expect(screen.queryByRole('region', { name: 'Market performance cards' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Best & Worst Campaign / Channel' })).toBeNull();
    expect(screen.getByRole('table').textContent).toContain('Tie');
  });

  it('shows a neutral cannot-determine state when every ROI is null', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ spend: 0, revenue: 50 }),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv', spend: 0, revenue: 80 }),
    ]} />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'Winner cannot be determined - ROI data missing',
    );
    expect(screen.queryByRole('region', { name: 'Market performance cards' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Best & Worst Campaign / Channel' })).toBeNull();
    expect(screen.getByRole('table').textContent).toContain('N/A');
    expect(screen.getByRole('table').textContent).toContain('ROAS');
  });

  it('shows missing clicks as N/A while still comparing other rows', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ clicks: null }),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
    ]} />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    const table = await screen.findByRole('table');
    expect(table.textContent).toContain('N/A - Missing clicks data');
    expect(table.textContent).toContain('Conversion Rate');
    expect(table.textContent).toContain('30.0%');
  });

  it('keeps date range in the winner summary and omits the removed card sections', async () => {
    render(<MarketComparison analyses={[
      { ...makeAnalysis(), dateRange: 'Jan 1 - Jan 7', rowsCount: 7 },
      {
        ...makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv', spend: 200, revenue: 300 }),
        dateRange: 'Jan 1 - Jan 30',
        rowsCount: 30,
      },
    ]} />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    const winner = await screen.findByTestId('overall-winner');
    expect(winner.textContent).toContain('Jan 1 - Jan 7 · 7 rows');
    expect(winner.textContent).toContain('Jan 1 - Jan 30 · 30 rows');
    expect(winner.textContent).toContain('Date ranges differ, compare ratios instead of absolute Spend / Revenue');
    expect(screen.queryByRole('region', { name: 'Market performance cards' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Best & Worst Campaign / Channel' })).toBeNull();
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

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect(await screen.findByTestId('overall-winner-reason')).toHaveProperty(
      'textContent',
      'Winner cannot be determined - ROI data missing',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('removes per-analysis KPI and campaign summary cards while retaining the comparison table', async () => {
    render(<MarketComparison analyses={[
      makeAnalysis(),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
    ]} />);

    selectSavedAnalysis(1, 'China', 'china.csv');
    selectSavedAnalysis(2, 'Chile', 'chile.csv');
    expect(await screen.findByRole('table')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Market performance cards' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Best & Worst Campaign / Channel' })).toBeNull();
  });
});
