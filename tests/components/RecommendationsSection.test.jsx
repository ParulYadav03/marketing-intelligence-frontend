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
  },
];

function RecommendationHarness() {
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
      recommendations={recommendations}
      summary={{ high_count: 1, estimated_impact: 'Positive' }}
      market="United Kingdom (London)"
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

  it('updates statuses, prevents repeat decisions, and exports all recommendations with status/KPIs/market', async () => {
    render(<RecommendationHarness />);

    const cards = screen.getAllByRole('article');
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
    expect(within(approvedCard).getByRole('button', { name: 'Reject' }).disabled).toBe(true);
    expect(within(rejectedCard).getByRole('button', { name: 'Approve' }).disabled).toBe(true);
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

  it('keeps decisions across Back to Insights and clears them for a new analysis', () => {
    render(<RecommendationHarness />);
    const card = screen.getAllByRole('article')[0];

    fireEvent.click(within(card).getByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to Insights' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Recommendations' }));

    expect(within(screen.getAllByRole('article')[0]).getByRole('button', { name: 'Approved' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start New Analysis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Recommendations' }));
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Approved: 0');
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Pending: 3');
  });

  it('filters recommendations by their review status', () => {
    render(<RecommendationHarness />);
    const firstCard = screen.getAllByRole('article').find((card) => card.textContent.includes('Scale Search'));
    fireEvent.click(within(firstCard).getByRole('button', { name: 'Approve' }));

    fireEvent.click(screen.getByRole('button', { name: 'Approved (1)' }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('Scale Search')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pending (2)' }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.queryByText('Scale Search')).toBeNull();
  });
});
