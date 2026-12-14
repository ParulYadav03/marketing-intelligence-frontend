// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Dashboard from './Dashboard';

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
});
