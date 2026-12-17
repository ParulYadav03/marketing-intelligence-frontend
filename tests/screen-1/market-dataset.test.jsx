// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { analyzeFile, getSampleInsights } from '../../src/services/api';

const persistenceMocks = vi.hoisted(() => ({
  supabaseConfigured: false,
  saveAnalysisToDb: vi.fn(),
}));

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
  get isSupabaseConfigured() {
    return persistenceMocks.supabaseConfigured;
  },
  supabase: null,
}));

vi.mock('../../src/services/supabaseDb', () => ({
  getLatestAnalysisFromDb: vi.fn(async () => null),
  saveAnalysisToDb: persistenceMocks.saveAnalysisToDb,
}));

const REQUIRED_COLUMNS = [
  'date',
  'campaign',
  'channel',
  'spend',
  'revenue',
  'clicks',
  'conversions',
  'impressions',
];
const VALID_CSV = `${REQUIRED_COLUMNS.join(',')}\n2026-04-01,Campaign,Search,100,200,20,4,1000`;

function makeCsvFile(name = 'campaign.csv', content = VALID_CSV, type = 'text/csv') {
  const file = new File([content], name, { type });
  Object.defineProperty(file, 'text', { configurable: true, value: async () => content });
  return file;
}

function makeAnalysis() {
  return {
    file_name: 'campaign.csv',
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

async function uploadFile(container, file) {
  fireEvent.change(container.querySelector('input[type="file"]'), {
    target: { files: [file] },
  });
}

function expectStepsLocked(locked) {
  expect(screen.getByRole('button', { name: '2. Performance & Ask AI' }).disabled).toBe(locked);
  expect(screen.getByRole('button', { name: '3. Strategic Recommendations' }).disabled).toBe(locked);
}

describe('Screen 1 - Market & Dataset Setup', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState({}, '', '/upload');
    analyzeFile.mockImplementation(async () => makeAnalysis());
    getSampleInsights.mockImplementation(async () => makeAnalysis());
    persistenceMocks.supabaseConfigured = false;
    persistenceMocks.saveAnalysisToDb.mockReset();
    persistenceMocks.saveAnalysisToDb.mockResolvedValue({ id: 'database-analysis-id' });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.clearAllMocks();
  });

  it('requires a market and valid file, and updates the selected-market badge', async () => {
    const { container } = render(<App />);
    const analyzeButton = screen.getByRole('button', { name: 'Analyze Campaign Performance' });
    expect(analyzeButton.disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    expect(analyzeButton.disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Select China market' }).getAttribute('aria-pressed')).toBe('true');

    await uploadFile(container, makeCsvFile());
    await screen.findByText('Validated & Ready to Analyze');
    await waitFor(() => expect(analyzeButton.disabled).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: 'Select United Kingdom (London) market' }));
    expect(screen.getByRole('button', { name: 'Select China market' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Select United Kingdom (London) market' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(screen.getByRole('complementary')).getByText('United Kingdom (London)', { selector: 'span' })).toBeTruthy();
    expect(analyzeButton.disabled).toBe(false);
  });

  it.each([
    ['PDF', 'campaign.pdf', 'application/pdf'],
    ['PNG', 'campaign.png', 'image/png'],
    ['text', 'campaign.txt', 'text/plain'],
  ])('rejects a non-CSV %s file without unlocking analysis', async (_label, name, type) => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(container, makeCsvFile(name, 'not a CSV', type));

    expect((await screen.findByRole('alert')).textContent).toMatch(/CSV file only/i);
    expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' }).disabled).toBe(true);
    expectStepsLocked(true);
    expect(localStorage.getItem('marketing_upload')).toBeNull();
  });

  it.each([
    ['empty file', ''],
    ['header-only file', `${REQUIRED_COLUMNS.join(',')}\n`],
  ])('rejects an %s and keeps analysis locked', async (_description, content) => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(container, makeCsvFile('empty.csv', content));

    expect((await screen.findByRole('alert')).textContent).toMatch(/empty|at least one data row/i);
    expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' }).disabled).toBe(true);
    expectStepsLocked(true);
  });

  it.each(REQUIRED_COLUMNS)('rejects a CSV missing the %s column', async (missingColumn) => {
    const columns = REQUIRED_COLUMNS.filter((column) => column !== missingColumn);
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(
      container,
      makeCsvFile('missing-column.csv', `${columns.join(',')}\n${columns.map(() => '1').join(',')}`),
    );

    expect((await screen.findByRole('alert')).textContent).toMatch(new RegExp(`missing required columns:.*${missingColumn}`, 'i'));
    expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' }).disabled).toBe(true);
    expectStepsLocked(true);
  });

  it.each([
    ['spend', '-100,200,20,4,1000'],
    ['clicks', '100,200,-5,4,1000'],
  ])('rejects negative %s values', async (_metric, values) => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(container, makeCsvFile('negative.csv', `${REQUIRED_COLUMNS.join(',')}\n2026-04-01,Campaign,Search,${values}`));

    expect((await screen.findByRole('alert')).textContent).toMatch(/invalid numeric data|non-negative/i);
    expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' }).disabled).toBe(true);
    expectStepsLocked(true);
  });

  it('accepts a valid CSV and enables analysis', async () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(container, makeCsvFile());

    expect(await screen.findByText('Validated & Ready to Analyze')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' }).disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
    expectStepsLocked(false);
  });

  it('keeps analysis locked until asynchronous CSV validation completes', async () => {
    let resolveFileText;
    const file = makeCsvFile('slow.csv');
    Object.defineProperty(file, 'text', {
      value: () => new Promise((resolve) => {
        resolveFileText = resolve;
      }),
    });
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(container, file);

    expect(screen.getByRole('button', { name: 'Validating CSV...' }).disabled).toBe(true);
    expectStepsLocked(true);
    resolveFileText(VALID_CSV);

    expect(await screen.findByText('Validated & Ready to Analyze')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' }).disabled).toBe(false));
    expectStepsLocked(false);
  });

  it('accepts a dragged CSV file', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    const dropZone = screen.getByText('Drag & drop your synthetic campaign CSV here,').parentElement.parentElement;
    fireEvent.drop(dropZone, { dataTransfer: { files: [makeCsvFile('dropped.csv')] } });

    expect(await screen.findByText('dropped.csv')).toBeTruthy();
    expect(await screen.findByText('Validated & Ready to Analyze')).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' }).disabled).toBe(false));
  });

  it('starts sample analysis without a file and requires a market first', async () => {
    render(<App />);
    const sampleButton = screen.getByRole('button', { name: 'Use Sample Synthetic Dataset' });
    expect(sampleButton.disabled).toBe(true);
    expect(getSampleInsights).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    expect(sampleButton.disabled).toBe(false);
    fireEvent.click(sampleButton);

    expect(await screen.findByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();
    expect(getSampleInsights).toHaveBeenCalledWith({ market: 'China' });
    expect(localStorage.getItem('lastAnalysis:demo-user')).not.toBeNull();
  });

  it('shows a spinner and blocks duplicate requests until analysis finishes', async () => {
    let resolveAnalysis;
    analyzeFile.mockImplementation(() => new Promise((resolve) => {
      resolveAnalysis = resolve;
    }));
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(container, makeCsvFile());
    await screen.findByText('Validated & Ready to Analyze');
    await waitFor(() => expect(localStorage.getItem('marketing_upload')).not.toBeNull());

    const analyzeButton = screen.getByRole('button', { name: 'Analyze Campaign Performance' });
    fireEvent.click(analyzeButton);
    await waitFor(() => expect(analyzeFile).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Analyzing...' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Analyzing...' }).querySelector('svg.animate-spin')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Analyzing...' }));
    expect(analyzeFile).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/upload');

    resolveAnalysis(makeAnalysis());
    expect(await screen.findByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();
    expect(window.location.pathname).toBe('/results');
  }, 20000);

  it('marks a newly analyzed history entry persisted after the database confirms it', async () => {
    persistenceMocks.supabaseConfigured = true;
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(container, makeCsvFile());
    await screen.findByText('Validated & Ready to Analyze');

    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Performance' }));
    expect(await screen.findByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();

    const savedEntry = JSON.parse(localStorage.getItem('analysisHistory:demo-user'))[0];
    expect(persistenceMocks.saveAnalysisToDb).toHaveBeenCalledTimes(1);
    expect(savedEntry.persisted).toBe(true);
    expect(savedEntry.persistedId).toBe('database-analysis-id');
    expect(savedEntry.saving).toBe(false);
  });

  it('keeps a failed database save local and records the save error', async () => {
    persistenceMocks.supabaseConfigured = true;
    persistenceMocks.saveAnalysisToDb.mockRejectedValueOnce(new Error('database unavailable'));
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Select China market' }));
    await uploadFile(container, makeCsvFile());
    await screen.findByText('Validated & Ready to Analyze');

    fireEvent.click(screen.getByRole('button', { name: 'Analyze Campaign Performance' }));
    expect(await screen.findByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();

    const savedEntry = JSON.parse(localStorage.getItem('analysisHistory:demo-user'))[0];
    expect(savedEntry.persisted).toBe(false);
    expect(savedEntry.saving).toBe(false);
    expect(savedEntry.saveError).toBe('Failed to save');
  });
});
