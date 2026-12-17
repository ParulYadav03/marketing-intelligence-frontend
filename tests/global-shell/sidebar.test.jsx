// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '../../src/components/Sidebar';

const MARKETS = ['China', 'United Kingdom (London)', 'Chile', 'United States'];
const EXPECTED_ORDER = [
  '1. Market & Dataset',
  '2. Performance & Ask AI',
  '3. Strategic Recommendations',
  '4. Market Comparison',
  '5. Analysis History',
];

function renderSidebar(props = {}) {
  return render(
    <Sidebar
      collapsed={false}
      onToggle={vi.fn()}
      activeId="upload"
      onNavigate={vi.fn()}
      selectedMarket="China"
      onMarketChange={vi.fn()}
      historyCount={0}
      {...props}
    />,
  );
}

afterEach(() => {
  cleanup();
});

describe('Global Shell - Sidebar', () => {
  it('renders menu items in exact order', () => {
    renderSidebar();
    const buttons = EXPECTED_ORDER.map((label) => screen.getByRole('button', { name: label }));
    const allButtons = screen.getAllByRole('button');
    const indices = buttons.map((btn) => allButtons.indexOf(btn));
    expect(indices).toEqual([...indices].sort((a, b) => a - b));
    expect(buttons.map((b) => b.getAttribute('aria-label') || b.textContent?.trim())).toEqual(EXPECTED_ORDER);
  });

  it('shows the same 5 menu items for each active screen state', () => {
    const activeIds = ['upload', 'insights', 'recommendations', 'market-comparison', 'history'];
    for (const activeId of activeIds) {
      const { unmount } = renderSidebar({ activeId });
      const labels = EXPECTED_ORDER.map((label) => screen.getByRole('button', { name: label }).getAttribute('aria-label'));
      expect(labels).toEqual(EXPECTED_ORDER);
      unmount();
    }
  });

  it.each(MARKETS)('shows active market badge for %s', (market) => {
    renderSidebar({ selectedMarket: market });
    expect(screen.getByText('Selected:')).toBeTruthy();
    expect(screen.getAllByText(market).length).toBeGreaterThan(0);
  });
});
