// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
    expect(within(cards).getByRole('button', { name: 'Open Chile analysis chile.csv' }).textContent).toContain('0.0%');
    expect(within(cards).getByRole('button', { name: 'Open Chile analysis chile.csv' }).textContent).not.toContain('TOP ROI');
  });

  it('shows a real synthesis failure with an explicit retry action', async () => {
    const onGenerateSynthesis = vi.fn()
      .mockRejectedValueOnce(new Error('backend unavailable'))
      .mockResolvedValueOnce('China and Chile comparisons use saved figures only.');
    render(
      <MarketComparison
        analyses={[makeAnalysis(), makeAnalysis({ id: 'chile-analysis', market: 'Chile', fileName: 'chile.csv' })]}
        onGenerateSynthesis={onGenerateSynthesis}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for China (china.csv)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select saved analysis for Chile (chile.csv)' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Failed to generate synthesis');
    fireEvent.click(screen.getByRole('button', { name: 'Retry Synthesis' }));
    expect(await screen.findByText('China and Chile comparisons use saved figures only.')).toBeTruthy();
    expect(onGenerateSynthesis).toHaveBeenCalledTimes(2);
  });
});
