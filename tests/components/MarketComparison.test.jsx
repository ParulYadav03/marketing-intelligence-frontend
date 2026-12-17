// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MarketComparison from '../../src/components/MarketComparison';

function makeAnalysis({
  id = 'china-analysis',
  market = 'China',
  fileName = 'china.csv',
  spend = 100,
  revenue = 200,
  roi = 100,
  conversions = 12,
  channel = 'Email',
  trend = [],
} = {}) {
  return {
    id,
    market,
    fileName,
    createdAt: '2026-12-16T10:00:00Z',
    normalized: {
      kpis: {
        totalSpend: spend,
        totalRevenue: revenue,
        roi,
        conversions,
      },
      bestChannel: channel,
      channelData: [{ channel, spend, revenue, conversions }],
      weeklyTrend: trend,
    },
  };
}

describe('MarketComparison', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('shows four empty market states without substituting zeroes when no analyses are saved', () => {
    render(<MarketComparison />);

    expect(screen.getByRole('heading', { name: 'Cross-Market Performance Comparison' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ask AMIA (Chat Closed)' }).disabled).toBe(true);
    expect(within(screen.getByRole('region', { name: 'Market performance cards' })).getAllByRole('button')).toHaveLength(4);
    expect(screen.getByRole('status').textContent).toContain(
      'No saved market data is available for the selected comparison.',
    );
    expect(screen.queryByText('$0.00')).toBeNull();
    expect(screen.getAllByLabelText(/Select saved analysis for/)).toHaveLength(4);
    expect(screen.getAllByLabelText(/Select saved analysis for/).every((select) => select.disabled)).toBe(true);
  });

  it('uses persisted analysis values and leaves markets without records empty', () => {
    render(<MarketComparison analyses={[makeAnalysis()]} />);

    const cards = screen.getByRole('region', { name: 'Market performance cards' });
    expect(within(cards).getByRole('button', { name: 'Open China analysis' }).textContent).toContain('100.0%');
    expect(within(cards).getByRole('button', { name: 'No Analysis Yet - Analyze United States' })).toBeTruthy();
    expect(screen.getAllByText('No saved analysis yet.')).toHaveLength(3);
    expect(screen.getByText('$100.00')).toBeTruthy();
    expect(screen.getByText('$200.00')).toBeTruthy();
    expect(screen.getByText('Email')).toBeTruthy();
  });

  it('renders all four saved markets in cards and the efficiency chart', () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ spend: 100, revenue: 250, roi: 150 }),
      makeAnalysis({ id: 'us-analysis', market: 'United States', fileName: 'us.csv', spend: 120, revenue: 240, roi: 100 }),
      makeAnalysis({ id: 'uk-analysis', market: 'United Kingdom (London)', fileName: 'uk.csv', spend: 80, revenue: 180, roi: 125 }),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv', spend: 90, revenue: 130, roi: 44.4 }),
    ]} />);

    const cards = screen.getByRole('region', { name: 'Market performance cards' });
    expect(within(cards).getAllByRole('button')).toHaveLength(4);
    expect(within(cards).getByRole('button', { name: 'Open China analysis' }).textContent).toContain('TOP ROI');
    expect(within(cards).getByRole('button', { name: 'Open United States analysis' })).toBeTruthy();
    expect(within(cards).getByRole('button', { name: 'Open United Kingdom (London) analysis' })).toBeTruthy();
    expect(within(cards).getByRole('button', { name: 'Open Chile analysis' })).toBeTruthy();
    expect(screen.getByTestId('comparison-chart')).toBeTruthy();
    expect(screen.queryByText('No saved market data is available for the selected comparison.')).toBeNull();
  });

  it('updates the visible matrix markets immediately when comparison chips change', () => {
    render(<MarketComparison analyses={[
      makeAnalysis(),
      makeAnalysis({ id: 'us-analysis', market: 'United States', fileName: 'us.csv' }),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Include United Kingdom (London) in comparison' }));
    fireEvent.click(screen.getByRole('button', { name: 'Include Chile in comparison' }));

    expect(screen.getByText('Comparison Mode: Side-by-Side (2 Selected)')).toBeTruthy();
    expect(screen.queryByLabelText('Select saved analysis for United Kingdom (London)')).toBeNull();
    expect(screen.queryByLabelText('Select saved analysis for Chile')).toBeNull();
    expect(screen.getByLabelText('Select saved analysis for China')).toBeTruthy();
    expect(screen.getByLabelText('Select saved analysis for United States')).toBeTruthy();
  });

  it('lets the user choose a different saved dataset for a market', () => {
    render(<MarketComparison analyses={[
      makeAnalysis({ id: 'china-new', fileName: 'new.csv', spend: 300, revenue: 600, roi: 100 }),
      makeAnalysis({ id: 'china-old', fileName: 'old.csv', spend: 100, revenue: 250, roi: 150 }),
      makeAnalysis({ id: 'us-analysis', market: 'United States', fileName: 'us.csv' }),
    ]} />);

    const selector = screen.getByLabelText('Select saved analysis for China');
    expect(selector.value).toBe('china-new');
    fireEvent.change(selector, { target: { value: 'china-old' } });

    expect(screen.getAllByText('150.0%')).toHaveLength(2);
    expect(screen.getByText('$250.00')).toBeTruthy();
  });

  it('opens saved market analyses and sends missing markets to dataset setup', () => {
    const savedAnalysis = makeAnalysis();
    const onReopenAnalysis = vi.fn();
    const onAnalyzeMarket = vi.fn();
    render(
      <MarketComparison
        analyses={[savedAnalysis]}
        onReopenAnalysis={onReopenAnalysis}
        onAnalyzeMarket={onAnalyzeMarket}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open China analysis' }));
    expect(onReopenAnalysis).toHaveBeenCalledWith(savedAnalysis, '/results');

    fireEvent.click(screen.getByRole('button', { name: 'No Analysis Yet - Analyze United States' }));
    expect(onAnalyzeMarket).toHaveBeenCalledWith('United States');

    fireEvent.click(screen.getByRole('button', { name: 'View Recommendations' }));
    expect(onReopenAnalysis).toHaveBeenLastCalledWith(savedAnalysis, '/recommendations');
  });

  it('opens AMIA with a saved analysis from the comparison page', () => {
    const savedAnalysis = makeAnalysis();
    const onAskAmia = vi.fn();
    render(<MarketComparison analyses={[savedAnalysis]} onAskAmia={onAskAmia} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ask AMIA (Chat Closed)' }));

    expect(onAskAmia).toHaveBeenCalledWith(savedAnalysis);
  });

  it('adds a custom market only when its saved analysis is available', () => {
    render(<MarketComparison analyses={[
      makeAnalysis(),
      makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' }),
      makeAnalysis({ id: 'brazil-analysis', market: 'Brazil', fileName: 'brazil.csv' }),
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Include United States in comparison' }));
    fireEvent.click(screen.getByRole('button', { name: 'Include United Kingdom (London) in comparison' }));
    fireEvent.click(screen.getByRole('button', { name: /Add Custom Market/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Brazil/ }));

    expect(screen.getByLabelText('Select saved analysis for Brazil')).toBeTruthy();
    expect(screen.getByText('Comparison Mode: Side-by-Side (3 Selected)')).toBeTruthy();
  });

  it('stacks market cards on small screens', () => {
    render(<MarketComparison />);

    expect(screen.getByRole('region', { name: 'Market performance cards' }).className).toContain(
      'grid-cols-1',
    );
  });

  it('derives ROI, revenue, stability, and calibration notes from saved market data', () => {
    render(<MarketComparison analyses={[
      makeAnalysis({
        trend: [
          { spend: 100, revenue: 200 },
          { spend: 100, revenue: 210 },
        ],
        spend: 200,
        revenue: 410,
        roi: 105,
      }),
      makeAnalysis({
        id: 'us-analysis',
        market: 'United States',
        fileName: 'us.csv',
        trend: [
          { spend: 100, revenue: 100 },
          { spend: 100, revenue: 300 },
        ],
        spend: 200,
        revenue: 400,
        roi: 100,
      }),
    ]} />);

    expect(screen.getByText(/Highest ROI 105\.0%/)).toBeTruthy();
    expect(screen.getByText(/Highest revenue \$410/)).toBeTruthy();
    expect(screen.getByText(/Most stable dated ROI/)).toBeTruthy();
    expect(screen.getByText(/Lowest ROI - needs calibration/)).toBeTruthy();
  });

  it('exports selected comparisons as CSV from saved analysis values', () => {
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
      render(<MarketComparison analyses={[
        makeAnalysis(),
        makeAnalysis({ id: 'us-analysis', market: 'United States', fileName: 'us.csv', spend: 50, revenue: 180, roi: 260 }),
      ]} />);
      fireEvent.click(screen.getByRole('button', { name: 'Export Comparison (CSV)' }));

      expect(createObjectURL).toHaveBeenCalled();
      const csv = blobConstructor.mock.instances[0].parts[0];
      expect(csv).toContain('China (china.csv)');
      expect(csv).toContain('United States (us.csv)');
      expect(csv).toContain('Total Revenue,200,180');
      expect(csv).not.toContain('0.00');
    } finally {
      globalThis.Blob = originalBlob;
      if (originalCreateObjectURL === undefined) delete window.URL.createObjectURL;
      else Object.defineProperty(window.URL, 'createObjectURL', { configurable: true, value: originalCreateObjectURL });
      if (originalRevokeObjectURL === undefined) delete window.URL.revokeObjectURL;
      else Object.defineProperty(window.URL, 'revokeObjectURL', { configurable: true, value: originalRevokeObjectURL });
    }
  });
});
