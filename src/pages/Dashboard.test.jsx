// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Dashboard from './Dashboard';
import { getLatestAnalysisFromDb } from '../services/supabaseDb';

vi.mock('../services/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: null,
}));

vi.mock('../services/supabaseDb', () => ({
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

    expect(screen.getByText('Upload your marketing data')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Analyze Campaign Data' })).toBeTruthy();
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

    expect(screen.getByText('Performance insights')).toBeTruthy();
    expect(screen.getByTestId('current-path').textContent).toBe('/results');
    expect(screen.getByText('Completed')).toBeTruthy();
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

    expect(await screen.findByText('Performance insights')).toBeTruthy();
    expect(getLatestAnalysisFromDb).not.toHaveBeenCalled();
  });

  it('keeps insights export disabled while analysis is restoring', () => {
    localStorage.clear();

    render(
      <MemoryRouter initialEntries={['/results']}>
        <Routes>
          <Route path="/results" element={<Dashboard routeStep={2} />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Loading analysis...')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export' }).disabled).toBe(true);
  });
});
