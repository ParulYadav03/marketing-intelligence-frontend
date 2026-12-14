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
    action: 'Increase Search budget.',
  },
  {
    id: 'rec-2',
    title: 'Reduce Social',
    channel: 'Meta',
    priority: 'Medium',
    spend: 80,
    revenue: 40,
    action: 'Reduce Social spend.',
  },
  {
    id: 'rec-3',
    title: 'Maintain Video',
    channel: 'YouTube',
    priority: 'Low',
    spend: 50,
    revenue: 100,
    action: 'Maintain current spend.',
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

  it('updates statuses, prevents repeat decisions, and exports all three current states', () => {
    render(<RecommendationHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(screen.getByText('Approve at least 1 recommendation to export.')).toBeTruthy();
    expect(createObjectURL).not.toHaveBeenCalled();

    const cards = screen.getAllByRole('article');
    const approvedCard = cards.find((card) => card.textContent.includes('Scale Search'));
    const rejectedCard = cards.find((card) => card.textContent.includes('Reduce Social'));

    fireEvent.click(within(approvedCard).getByRole('button', { name: 'Approve' }));
    fireEvent.click(within(rejectedCard).getByRole('button', { name: 'Reject' }));

    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Total: 3');
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Approved: 1');
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Rejected: 1');
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Pending: 1');
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(rejectedCard.textContent).toContain('Rejected');
    expect(screen.getAllByRole('article')[2].textContent).toContain('Pending');

    expect(within(approvedCard).getByRole('button', { name: 'Applied' }).disabled).toBe(true);
    expect(within(approvedCard).getByRole('button', { name: 'Reject' }).disabled).toBe(true);
    expect(within(rejectedCard).getByRole('button', { name: 'Approve' }).disabled).toBe(true);
    expect(within(rejectedCard).getByRole('button', { name: 'Rejected' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    const csv = blobConstructor.mock.instances[0].parts[0];
    expect(csv.split('\n')).toEqual([
      'title,channel,priority,status,spend,revenue,roas,action',
      'Scale Search,Google,High,Applied,100,250,2.5,Increase Search budget.',
      'Reduce Social,Meta,Medium,Rejected,80,40,0.5,Reduce Social spend.',
      'Maintain Video,YouTube,Low,Pending,50,100,2,Maintain current spend.',
    ]);
  });

  it('keeps decisions across Back to Insights and clears them for a new analysis', () => {
    render(<RecommendationHarness />);
    const card = screen.getAllByRole('article')[0];

    fireEvent.click(within(card).getByRole('button', { name: 'Approve' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to Insights' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Recommendations' }));

    expect(within(screen.getAllByRole('article')[0]).getByRole('button', { name: 'Applied' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Start New Analysis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Recommendations' }));
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Approved: 0');
    expect(screen.getByTestId('recommendation-summary').textContent).toContain('Pending: 3');
  });
});
