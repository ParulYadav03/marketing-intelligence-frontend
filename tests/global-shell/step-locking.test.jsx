// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '../../src/components/Sidebar';

function renderSidebar(props = {}) {
  const onNavigate = vi.fn();
  render(
    <Sidebar
      collapsed={false}
      onToggle={vi.fn()}
      activeId="upload"
      onNavigate={onNavigate}
      selectedMarket="China"
      onMarketChange={vi.fn()}
      historyCount={0}
      locks={{}}
      {...props}
    />,
  );
  return { onNavigate };
}

afterEach(() => {
  cleanup();
});

describe('Global Shell - Step locking', () => {
  it('CASE A: locks Step 2 and Step 3 when no dataset is available', () => {
    const { onNavigate } = renderSidebar({
      locks: {
        insights: 'Upload dataset first',
        recommendations: 'Upload dataset first',
      },
    });

    const step2 = screen.getByRole('button', { name: '2. Performance & Ask AI' });
    const step3 = screen.getByRole('button', { name: '3. Strategic Recommendations' });

    expect(step2).toHaveProperty('disabled', true);
    expect(step3).toHaveProperty('disabled', true);
    expect(step2.getAttribute('title')).toMatch(/Upload dataset first/i);
    expect(step3.getAttribute('title')).toMatch(/Upload dataset first/i);

    fireEvent.click(step2);
    fireEvent.click(step3);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('CASE B: unlocks Step 2 and Step 3 after dataset is available', () => {
    const { onNavigate } = renderSidebar({ locks: {} });
    const step2 = screen.getByRole('button', { name: '2. Performance & Ask AI' });
    const step3 = screen.getByRole('button', { name: '3. Strategic Recommendations' });

    expect(step2).toHaveProperty('disabled', false);
    expect(step3).toHaveProperty('disabled', false);
    fireEvent.click(step2);
    fireEvent.click(step3);
    expect(onNavigate).toHaveBeenCalledWith('insights');
    expect(onNavigate).toHaveBeenCalledWith('recommendations');
  });

  it('CASE C: locks Step 4 and Step 5 when history is empty', () => {
    const { onNavigate } = renderSidebar({
      historyCount: 0,
      locks: {
        'market-comparison': 'Save an analysis first',
        history: 'Save an analysis first',
      },
    });

    const step4 = screen.getByRole('button', { name: '4. Market Comparison' });
    const step5 = screen.getByRole('button', { name: '5. Analysis History' });
    expect(step4).toHaveProperty('disabled', true);
    expect(step5).toHaveProperty('disabled', true);
    expect(step4.getAttribute('title')).toMatch(/Save an analysis first/i);
    fireEvent.click(step4);
    fireEvent.click(step5);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('CASE D: unlocks Step 4 and Step 5 when history has analyses', () => {
    const { onNavigate } = renderSidebar({ historyCount: 2, locks: {} });
    const step4 = screen.getByRole('button', { name: '4. Market Comparison' });
    const step5 = screen.getByRole('button', { name: '5. Analysis History' });
    expect(step4).toHaveProperty('disabled', false);
    expect(step5).toHaveProperty('disabled', false);
    fireEvent.click(step4);
    fireEvent.click(step5);
    expect(onNavigate).toHaveBeenCalledWith('market-comparison');
    expect(onNavigate).toHaveBeenCalledWith('history');
  });
});
