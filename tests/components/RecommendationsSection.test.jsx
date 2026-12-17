// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import RecommendationsSection from '../../src/components/RecommendationsSection';

const recommendations = [
  {
    id: 'rec-1',
    title: 'Scale Search',
    channel: 'Google',
    priority: 'High',
    spend: 100,
    revenue: 250,
    estimated_impact: '+$150 revenue',
    reason: 'Strong ROI',
    target_audience_icp: {
      primary_segment: 'London fragrance collectors',
      key_motivations: 'Rare compositions and provenance',
      channel_friction: 'Requires specialist-led discovery',
    },
  },
  {
    id: 'rec-2',
    title: 'Reduce Social',
    channel: 'Meta',
    priority: 'Medium',
    spend: 80,
    revenue: 40,
    estimated_impact: '-$40 waste',
    reason: 'Low efficiency',
    target_audience: {
      primarySegment: 'Luxury gifting patrons',
      keyMotivations: 'Exclusive gifting experiences',
      channelFriction: 'Cold traffic has low intent',
    },
  },
  {
    id: 'rec-3',
    title: 'Maintain Video',
    channel: 'YouTube',
    priority: 'Low',
    spend: 50,
    revenue: 100,
    estimated_impact: 'Stable',
    reason: 'Consistent',
    primary_segment: 'Niche scent enthusiasts',
    key_motivations: 'Craft and olfactory discovery',
    channel_friction: 'Needs premium creative',
  },
];

function makeIcpProfile(market, motivation = 'Rare compositions and provenance') {
  return {
    success: true,
    status: 'generated',
    market,
    who: {
      age_band: 'Not available in supplied dataset; customer age was not measured.',
      motivation,
      occasion: 'Strategic hypothesis based on the market context.',
      evidence: 'Based on: Google',
    },
    behaviour: 'Strategic hypothesis based on market context, not directly measured.',
    best_channels: [
      { channel: 'Google', why: 'Highest revenue in the supplied analysis.' },
      { channel: 'Email', why: 'Strong conversion evidence.' },
    ],
    what_not_to_do: ['Avoid discounts.', 'Avoid mass ads.', 'Avoid untargeted outreach.'],
  };
}

function RecommendationHarness({
  market = 'United Kingdom (London)',
  recommendationsData = recommendations,
  marketIcpData = makeIcpProfile('United Kingdom (London)'),
  simulatorData = { spend: 1000, revenue: 2000, roi: 100 },
  marketIcpLoading = false,
  marketIcpError = '',
  channelData = [],
  onSaveHistory = vi.fn(),
  historySaved = false,
  recommendationError = '',
  onRetryRecommendations = vi.fn(),
} = {}) {
  const [statuses, setStatuses] = useState({});
  const [showRecommendations, setShowRecommendations] = useState(true);

  if (!showRecommendations) {
    return (
      <button type="button" onClick={() => setShowRecommendations(true)}>
        Open Recommendations
      </button>
    );
  }

  return (
    <RecommendationsSection
      recommendations={recommendationsData}
      channelData={channelData}
      summary={{ high_count: 1, estimated_impact: 'Positive' }}
      market={market}
      marketIcpData={marketIcpData}
      marketIcpLoading={marketIcpLoading}
      marketIcpError={marketIcpError}
      simulatorData={simulatorData}
      onSaveHistory={onSaveHistory}
      historySaved={historySaved}
      recommendationError={recommendationError}
      onRetryRecommendations={onRetryRecommendations}
      kpis={{ revenue: 1000, spend: 400, roi: 2.5, conversions: 120, ctr: 1.8, cpa: 3.33 }}
      statuses={statuses}
      onStatusChange={(id, status) => setStatuses((previous) => ({ ...previous, [id]: status }))}
      onBack={() => setShowRecommendations(false)}
      onStartOver={() => {
        setStatuses({});
        setShowRecommendations(false);
      }}
      title="Recommendations"
      description="Test recommendations"
    />
  );
}

describe('RecommendationsSection', () => {
  let originalBlob;
  let originalCreateObjectURL;
  let originalRevokeObjectURL;
  let blobConstructor;
  let createObjectURL;

  beforeEach(() => {
    originalBlob = globalThis.Blob;
    originalCreateObjectURL = window.URL.createObjectURL;
    originalRevokeObjectURL = window.URL.revokeObjectURL;
    blobConstructor = vi.fn(function (parts) {
      this.parts = parts;
    });
    createObjectURL = vi.fn(() => 'blob:recommendations');
    globalThis.Blob = blobConstructor;
    Object.defineProperty(window.URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(window.URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    globalThis.Blob = originalBlob;
    if (originalCreateObjectURL === undefined) {
      delete window.URL.createObjectURL;
    } else {
      Object.defineProperty(window.URL, 'createObjectURL', {
        configurable: true,
        value: originalCreateObjectURL,
      });
    }
    if (originalRevokeObjectURL === undefined) {
      delete window.URL.revokeObjectURL;
    } else {
      Object.defineProperty(window.URL, 'revokeObjectURL', {
        configurable: true,
        value: originalRevokeObjectURL,
      });
    }
    vi.restoreAllMocks();
  });

  it('renders a compact, evidence-grounded ICP profile in the strategy panel only', () => {
    render(<RecommendationHarness />);

    const strategyPanel = screen.getByRole('complementary', { name: 'Market strategy and budget for United Kingdom (London)' });
    expect(within(strategyPanel).getByText('Age not measured')).toBeTruthy();
    expect(within(strategyPanel).getByText('Rare compositions')).toBeTruthy();
    expect(within(strategyPanel).getByText('provenance')).toBeTruthy();
    expect(within(strategyPanel).getAllByText('Not measured')).toHaveLength(1);
    expect(within(strategyPanel).getByText('Based on: Google')).toBeTruthy();
    expect(within(strategyPanel).getByText('Based on top channels: Google + Email')).toBeTruthy();
    expect(within(strategyPanel).getAllByText('Metric unavailable')).toHaveLength(2);
    expect(within(strategyPanel).getByText('Avoid discounts')).toBeTruthy();
    expect(strategyPanel.querySelectorAll('p')).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'Target Audience (ICP)' })).toBeNull();
  });

  it('shows backend insufficient-data and ICP request errors without a placeholder persona', () => {
    const { rerender } = render(
      <RecommendationHarness
        marketIcpData={{
          success: true,
          status: 'insufficient_data',
          message: 'Insufficient data to define ICP for this market',
        }}
      />,
    );

    expect(screen.getByText('Insufficient data to define ICP for this market')).toBeTruthy();
    expect(screen.queryByText('Rare compositions and provenance')).toBeNull();

    rerender(
      <RecommendationHarness
        marketIcpData={null}
        marketIcpError="AI is unavailable, please try again."
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Could not load the market ICP: AI is unavailable, please try again.',
    );
  });

  it('renders best channels as one compact metric each', () => {
    render(
      <RecommendationHarness
        channelData={[
          { channel: 'Google', roi: 642.3, conversions: 341 },
          { channel: 'Email', revenue: 10910, conversions: 25 },
        ]}
      />,
    );

    const strategyPanel = screen.getByRole('complementary', { name: 'Market strategy and budget for United Kingdom (London)' });
    expect(within(strategyPanel).getByText('ROI 642%')).toBeTruthy();
    expect(within(strategyPanel).getByText('Revenue 10,910')).toBeTruthy();
    expect(within(strategyPanel).queryByText('Highest revenue in the supplied analysis.')).toBeNull();
  });

  it('closes the strategy panel to expand recommendations and can reopen it', () => {
    render(<RecommendationHarness />);

    const layout = screen.getByTestId('recommendation-layout');
    expect(screen.getByTestId('recommendation-summary').className).toContain('flex-nowrap');
    expect(screen.queryByRole('button', { name: 'Strategy Tool' })).toBeNull();
    expect(layout.className).toContain('lg:grid-cols-[minmax(0,1fr)_352px]');
    fireEvent.click(screen.getByRole('button', { name: 'Close strategy tool' }));

    expect(screen.queryByRole('complementary', { name: 'Market strategy and budget for United Kingdom (London)' })).toBeNull();
    expect(layout.className).toContain('grid-cols-1');
    const strategyToolButton = screen.getByRole('button', { name: 'Strategy Tool' });
    expect(screen.getAllByRole('button', { name: 'Strategy Tool' })).toHaveLength(1);
    expect(strategyToolButton.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(strategyToolButton);
    expect(screen.getByRole('complementary', { name: 'Market strategy and budget for United Kingdom (London)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Strategy Tool' })).toBeNull();
  });

  it('defaults closed on mobile and reopens by default after a desktop remount', () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 768 });
    const { unmount } = render(<RecommendationHarness />);

    expect(screen.queryByRole('complementary', { name: 'Market strategy and budget for United Kingdom (London)' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Strategy Tool' })).toBeTruthy();
    unmount();

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
    const desktop = render(<RecommendationHarness />);
    expect(screen.getByRole('complementary', { name: 'Market strategy and budget for United Kingdom (London)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close strategy tool' }));
    desktop.unmount();

    const refreshed = render(<RecommendationHarness />);
    expect(screen.getByRole('complementary', { name: 'Market strategy and budget for United Kingdom (London)' })).toBeTruthy();
    refreshed.unmount();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth });
  });

  it('keeps recommendation metric chips on a single row', () => {
    render(
      <RecommendationHarness
        recommendationsData={recommendations.slice(0, 2).map((recommendation) => ({
          ...recommendation,
          conversions: 11,
        }))}
        channelData={[
            { channel: 'Google', roi: -20.58, spend: 100, revenue: 250, conversions: 11 },
            { channel: 'Meta', roi: 12.4, spend: 80, revenue: 40, conversions: 11 },
        ]}
      />,
    );

    screen.getAllByTestId('recommendation-card').slice(0, 2).forEach((card) => {
      const metricChips = within(card).getByTestId('recommendation-metric-chips');
      expect(metricChips.className).toContain('flex-nowrap');
      expect(metricChips.querySelectorAll(':scope > span')).toHaveLength(4);
    });
  });

  it('calculates projected spend, diminishing-return revenue, ROI, and guardrails', () => {
    render(<RecommendationHarness />);
    const adjustment = screen.getByRole('slider', { name: 'Budget adjustment' });

    expect(adjustment.value).toBe('0');
    expect(screen.getAllByText('$1,000.00')).toHaveLength(2);
    fireEvent.change(adjustment, { target: { value: '20' } });
    expect(screen.getByText('$1,200.00')).toBeTruthy();
    expect(screen.getByText('$2,320.00')).toBeTruthy();
    expect(screen.getByText('93.33%')).toBeTruthy();

    fireEvent.change(adjustment, { target: { value: '31' } });
    expect(screen.getByRole('alert').textContent).toContain(
      'High spend may dilute premium positioning - increase slowly',
    );
    fireEvent.change(adjustment, { target: { value: '-10' } });
    expect(screen.getByText('Lower spend may reduce visibility in this market')).toBeTruthy();
  });

  it('shows a finite zero ROI when the source budget is zero', () => {
    render(
      <RecommendationHarness
        simulatorData={{ spend: 0, revenue: 100, roi: null }}
      />,
    );

    expect(screen.getAllByText('0.00%').length).toBeGreaterThan(0);
    expect(screen.queryByText(/NaN|Infinity/)).toBeNull();
  });

  it('disables repeated history saves while saving and marks completion', async () => {
    let finishSave;
    const onSaveHistory = vi.fn(
      () => new Promise((resolve) => { finishSave = resolve; }),
    );
    render(<RecommendationHarness onSaveHistory={onSaveHistory} />);

    const saveButton = screen.getByRole('button', { name: 'Save to Analysis History' });
    fireEvent.click(saveButton);
    expect(await screen.findByRole('button', { name: 'Saving...' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Saving...' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Saving...' }));
    expect(onSaveHistory).toHaveBeenCalledTimes(1);

    finishSave();
    expect(await screen.findByRole('button', { name: 'Saved to Analysis History' })).toBeTruthy();
  });

  it('resets the simulator on market change and shows an empty-data state without invented numbers', () => {
    const { rerender } = render(<RecommendationHarness />);
    fireEvent.change(screen.getByRole('slider', { name: 'Budget adjustment' }), { target: { value: '25' } });

    rerender(
      <RecommendationHarness
        market="China"
        marketIcpData={makeIcpProfile('China', 'Private discovery and gifting')}
        simulatorData={{ spend: 500, revenue: 800, roi: 60, scope: 'china-analysis' }}
      />,
    );

    expect(screen.getByRole('slider', { name: 'Budget adjustment' }).value).toBe('0');
    expect(screen.getByRole('complementary', { name: 'Market strategy and budget for China' })).toBeTruthy();
    expect(screen.getAllByText('$500.00')).toHaveLength(2);
    expect(screen.getByText('Private discovery')).toBeTruthy();
    expect(screen.getByText('gifting')).toBeTruthy();

    rerender(
      <RecommendationHarness
        market="China"
        marketIcpData={null}
        simulatorData={null}
        recommendationsData={[]}
        channelData={[]}
      />,
    );
    const strategyPanel = screen.getByRole('complementary', { name: 'Market strategy and budget for China' });
    expect(within(strategyPanel).getByText('Upload dataset to use simulator')).toBeTruthy();
    expect(screen.queryByRole('slider', { name: 'Budget adjustment' })).toBeNull();
    expect(within(strategyPanel).getByText('No ICP profile is loaded for this market.')).toBeTruthy();
  });

  it('updates statuses, allows changing decisions, and exports decisions with KPIs/market', async () => {
    render(<RecommendationHarness />);

    const cards = screen.getAllByTestId('recommendation-card');
    const approvedCard = cards.find((card) => card.textContent.includes('Scale Search'));
    const rejectedCard = cards.find((card) => card.textContent.includes('Reduce Social'));
    const laterCard = cards.find((card) => card.textContent.includes('Maintain Video'));

    fireEvent.click(within(approvedCard).getByRole('button', { name: 'Approve' }));
    fireEvent.click(within(rejectedCard).getByRole('button', { name: 'Reject' }));
    fireEvent.click(within(laterCard).getByRole('button', { name: 'Later' }));

    const summary = screen.getByTestId('recommendation-summary').textContent;
    expect(summary).toContain('Total: 3');
    expect(summary).toContain('Approved: 1');
    expect(summary).toContain('Rejected: 1');
    expect(summary).toContain('Later: 1');
    expect(summary).toContain('Pending: 0');

    expect(await within(approvedCard).findByRole('button', { name: 'Approved' })).toBeTruthy();
    expect(await within(rejectedCard).findByRole('button', { name: 'Rejected' })).toBeTruthy();
    expect(await within(laterCard).findByRole('button', { name: 'Later' })).toBeTruthy();
    expect(within(approvedCard).getAllByText('Approved').length).toBeGreaterThan(0);
    expect(within(rejectedCard).getAllByText('Rejected').length).toBeGreaterThan(0);
    expect(within(laterCard).getAllByText('Later').length).toBeGreaterThan(0);

    expect(within(approvedCard).getByRole('button', { name: 'Approved' }).disabled).toBe(true);
    expect(within(approvedCard).getByRole('button', { name: 'Reject' }).disabled).toBe(false);
    expect(within(rejectedCard).getByRole('button', { name: 'Approve' }).disabled).toBe(false);
    expect(within(rejectedCard).getByRole('button', { name: 'Rejected' }).disabled).toBe(true);
    expect(within(laterCard).getByRole('button', { name: 'Later' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Export Decisions (CSV)' }));
    expect(createObjectURL).toHaveBeenCalled();
    const csv = blobConstructor.mock.instances[0].parts[0];
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Market,KPI Revenue,KPI Spend,KPI ROI,KPI Conversions,KPI CTR,KPI CPA,Recommendation Title,Channel,Priority,Effort,Status,Estimated Impact,Reason');
    expect(lines[1]).toBe('United Kingdom (London),1000,400,2.5,120,1.8,3.33,Scale Search,Google,High,,Approved,+$150 revenue,Strong ROI');
    expect(lines[2]).toBe('United Kingdom (London),1000,400,2.5,120,1.8,3.33,Reduce Social,Meta,Medium,,Rejected,-$40 waste,Low efficiency');
    expect(lines[3]).toBe('United Kingdom (London),1000,400,2.5,120,1.8,3.33,Maintain Video,YouTube,Low,,Later,Stable,Consistent');
  });

  it('allows a previously approved recommendation to be rejected', async () => {
    render(<RecommendationHarness />);
    const card = screen.getAllByTestId('recommendation-card')[0];

    fireEvent.click(within(card).getByRole('button', { name: 'Approve' }));
    expect(await within(card).findByRole('button', { name: 'Approved' })).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'Reject' }));
    expect(await within(card).findByRole('button', { name: 'Rejected' })).toBeTruthy();
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Approved: 0');
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Rejected: 1');
  });

  it('keeps decisions across Back to Insights and clears them for a new analysis', () => {
    render(<RecommendationHarness />);
    const card = screen.getAllByTestId('recommendation-card')[0];

    fireEvent.click(within(card).getByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to Insights' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Recommendations' }));

    expect(within(screen.getAllByTestId('recommendation-card')[0]).getByRole('button', { name: 'Approved' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start New Analysis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Recommendations' }));
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Approved: 0');
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Pending: 3');
  });

  it('filters recommendations by their review status', () => {
    render(<RecommendationHarness />);
    const firstCard = screen.getAllByTestId('recommendation-card').find((card) => card.textContent.includes('Scale Search'));
    fireEvent.click(within(firstCard).getByRole('button', { name: 'Approve' }));

    fireEvent.click(screen.getByRole('button', { name: 'Approved (1)' }));
    expect(screen.getAllByTestId('recommendation-card')).toHaveLength(1);
    expect(screen.getByText('Scale Search')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pending (2)' }));
    expect(screen.getAllByTestId('recommendation-card')).toHaveLength(2);
    expect(screen.queryByText('Scale Search')).toBeNull();
  });
});
