// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Dashboard from '../../src/pages/Dashboard';
import { getLatestAnalysisFromDb } from '../../src/services/supabaseDb';

vi.mock('../../src/services/api', async (importOriginal) => ({
  ...await importOriginal(),
  checkAiHealth: vi.fn(async () => ({ status: 'ok', ai_available: true })),
}));

vi.mock('../../src/services/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: null,
}));

vi.mock('../../src/services/supabaseDb', () => ({
  getLatestAnalysisFromDb: vi.fn(() => new Promise(() => {})),
  saveAnalysisToDb: vi.fn(),
  getAppliedRecommendationIdsFromDb: vi.fn(),
  saveRecommendationStateToDb: vi.fn(),
}));

function CurrentPath() {
  const location = useLocation();
  return <span data-testid="current-path">{location.pathname}</span>;
}

describe('Dashboard upload route', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'lastAnalysis:demo-user',
      JSON.stringify({
        market: 'China',
        kpis: { total_spend: 100, total_revenue: 200 },
        channel_breakdown: [{ channel: 'Meta', spend: 100, revenue: 200 }],
      }),
    );
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('keeps a fresh visit on upload when an older analysis is cached', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <>
                <Dashboard routeStep={1} />
                <CurrentPath />
              </>
            }
          />
          <Route
            path="/results"
            element={
              <>
                <p>Saved results</p>
                <CurrentPath />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Configure Market & Campaign Dataset')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' })).toBeTruthy();
    expect(screen.getByTestId('current-path').textContent).toBe('/');
    expect(screen.queryByText('Saved results')).toBeNull();
    expect(screen.queryByText('Completed')).toBeNull();
  });

  it('still restores persisted results when refreshing the results route', () => {
    render(
      <MemoryRouter initialEntries={['/results']}>
        <Routes>
          <Route
            path="/results"
            element={
              <>
                <Dashboard routeStep={2} />
                <CurrentPath />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();
    expect(screen.getByTestId('current-path').textContent).toBe('/results');
    expect(screen.getByText(/Calculated campaign metrics and interactive intelligence for/)).toBeTruthy();
  });

  it('uses the local analysis before waiting on a pending database restore', async () => {
    function StepHarness() {
      const [step, setStep] = useState(1);
      return (
        <>
          <button type="button" onClick={() => setStep(2)}>
            Open saved results
          </button>
          <Dashboard routeStep={step} />
        </>
      );
    }

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<StepHarness />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('Open saved results'));

    expect(await screen.findByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();
    expect(getLatestAnalysisFromDb).not.toHaveBeenCalled();
  });

  it('does not expose insights export while analysis is restoring', () => {
    localStorage.clear();

    render(
      <MemoryRouter initialEntries={['/results']}>
        <Routes>
          <Route path="/results" element={<Dashboard routeStep={2} />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Loading analysis...')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Export' })).toBeNull();
  });

  it('blocks analysis when a CSV contains invalid numeric values', async () => {
    const csv =
      'date,campaign,channel,spend,revenue,clicks,conversions,impressions\n' +
      '2026-04-01,Spring,Meta,not-a-number,200,10,2,1000';
    const file = new File([csv], 'invalid-metrics.csv', { type: 'text/csv' });
    Object.defineProperty(file, 'text', { value: async () => csv });
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Dashboard routeStep={1} />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [file] },
    });

    expect(await screen.findByText('Invalid file, missing required marketing columns')).toBeTruthy();
    expect(screen.getByText(/spend at row 2/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' }).disabled).toBe(true);
  });
});
