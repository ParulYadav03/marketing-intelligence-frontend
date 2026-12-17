// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { analyzeFile } from '../../src/services/api';

vi.mock('../../src/services/api', () => ({
  analyzeFile: vi.fn(),
  askQuestion: vi.fn(),
  checkAiHealth: vi.fn(async () => ({ status: 'ok', ai_available: true })),
  deleteAnalysis: vi.fn(async () => ({ success: true })),
  generateMarketIcpProfile: vi.fn(async () => ({ icp: null })),
  getAnalysisHistory: vi.fn(async () => ({ analyses: [] })),
  getRecommendationStatuses: vi.fn(async () => ({ statuses: {} })),
  getRecommendations: vi.fn(async () => ({ recommendations: [], summary: {} })),
  getSampleInsights: vi.fn(),
  saveRecommendationStatus: vi.fn(async () => ({ success: true, saved: true })),
}));

vi.mock('../../src/services/supabase', () => ({
  isSupabaseConfigured: false,
  supabase: null,
}));

vi.mock('../../src/services/supabaseDb', () => ({
  getLatestAnalysisFromDb: vi.fn(async () => null),
  saveAnalysisToDb: vi.fn(async () => ({})),
}));

function makeCsvFile(name = 'china.csv') {
  const content =
    'date,campaign,channel,spend,revenue,clicks,conversions,impressions\n' +
    '2026-04-01,Campaign,Search,100,200,20,4,1000';
  const file = new File([content], name, { type: 'text/csv' });
  Object.defineProperty(file, 'text', { value: async () => content });
  return file;
}

function makeAnalysis(file) {
  return {
    file_name: file.name,
    market: 'China',
    kpis: {
      total_spend: 100,
      total_revenue: 200,
      total_conversions: 4,
      total_clicks: 20,
      total_impressions: 1000,
      roi: 100,
      ctr: 2,
    },
    channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 200, roi: 100 }],
  };
}

async function uploadCsv(container, name = 'china.csv') {
  fireEvent.change(container.querySelector('input[type="file"]'), {
    target: { files: [makeCsvFile(name)] },
  });
  await screen.findByText('Validated & Ready to Analyze', {}, { timeout: 10000 });
  await waitFor(() => {
    expect(localStorage.getItem('marketing_upload')).not.toBeNull();
  }, { timeout: 10000 });
}

function expectStepLocks(locked) {
  const step2 = screen.getByRole('button', { name: '2. Performance & Ask AI' });
  const step3 = screen.getByRole('button', { name: '3. Strategic Recommendations' });
  expect(step2.disabled).toBe(locked);
  expect(step3.disabled).toBe(locked);
  if (locked) {
    expect(step2.title).toBe('Upload dataset first');
    expect(step3.title).toBe('Upload dataset first');
  }
}

describe('Global Shell - dataset removal', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    analyzeFile.mockImplementation(async (file) => makeAnalysis(file));
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.clearAllMocks();
  });

  it('unlocks Step 2 and Step 3 after a dataset is uploaded', async () => {
    const { container } = render(<App />);
    const topBarStep2 = screen.getByRole('button', { name: 'Step 2 - Performance & Ask AI' });
    expect(topBarStep2.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'China' },
    });

    await uploadCsv(container);

    await waitFor(() => expectStepLocks(false));
    expect(topBarStep2.disabled).toBe(false);
    expectStepLocks(false);
  });

  it('removing a file clears the active analysis and locks Step 2 and Step 3 while history stays available', async () => {
    const savedAnalysis = makeAnalysis(makeCsvFile());
    localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(savedAnalysis));
    localStorage.setItem('analysisHistory:demo-user', JSON.stringify([{
      id: 'saved-china',
      market: 'China',
      fileName: 'saved-china.csv',
      analysis: savedAnalysis,
    }]));
    const { container } = render(<App />);
    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'China' },
    });
    await uploadCsv(container);

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    expectStepLocks(true);
    expect(localStorage.getItem('lastAnalysis:demo-user')).toBeNull();
    expect(screen.getByRole('button', { name: '4. Market Comparison' }).disabled).toBe(false);
    expect(screen.getByRole('button', { name: '5. Analysis History' }).disabled).toBe(false);
  });

  it('redirects a direct Step 2 attempt to Step 1 after the dataset is removed', async () => {
    const { container } = render(<App />);
    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'China' },
    });
    await uploadCsv(container);
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    fireEvent.click(screen.getByRole('button', { name: 'Step 2 - Performance & Ask AI' }));

    expect(window.location.pathname).toBe('/');
    expect(screen.getByRole('button', { name: 'Step 2 - Performance & Ask AI' }).disabled).toBe(true);
    cleanup();
    window.history.replaceState({}, '', '/results');
    render(<App />);

    expect(await screen.findByText('Configure Market & Campaign Dataset')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Dataset removed. Upload again to continue.');
    expect(window.location.pathname).toBe('/upload');
    expectStepLocks(true);
  });

  it('re-unlocks after re-uploading the same file and calls the analyze API again', async () => {
    const { container } = render(<App />);
    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'China' },
    });
    await uploadCsv(container);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Performance' }));
    await screen.findByRole('heading', { name: /Performance Insights —/ }, { timeout: 10000 });
    expect(analyzeFile).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '1. Market & Dataset' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expectStepLocks(true);

    await uploadCsv(container);
    await waitFor(() => expectStepLocks(false), { timeout: 10000 });
    expectStepLocks(false);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Performance' }));

    await screen.findByRole('heading', { name: /Performance Insights —/ }, { timeout: 10000 });
    expect(analyzeFile).toHaveBeenCalledTimes(2);
  }, 20000);
});
