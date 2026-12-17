// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import {
  askQuestion,
  checkAiHealth,
  deleteAnalysis,
  generateMarketIcpProfile,
  getAnalysisHistory,
  getRecommendationStatuses,
  getRecommendations,
  saveRecommendationStatus,
} from '../../src/services/api';

const persistenceMocks = vi.hoisted(() => ({
  supabaseConfigured: false,
  saveAnalysisToDb: vi.fn(),
}));

vi.mock('../../src/services/api', () => ({
  analyzeFile: vi.fn(),
  askQuestion: vi.fn(),
  checkAiHealth: vi.fn(),
  deleteAnalysis: vi.fn(async () => ({ success: true })),
  generateMarketIcpProfile: vi.fn(),
  getAnalysisHistory: vi.fn(),
  getRecommendationStatuses: vi.fn(),
  getRecommendations: vi.fn(),
  getSampleInsights: vi.fn(),
  saveRecommendationStatus: vi.fn(async () => ({ success: true })),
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

const chinaAnalysis = {
  client_analysis_id: 'china-analysis',
  market: 'China',
  file_name: 'china.csv',
  kpis: { total_spend: 100, total_revenue: 200, roi: 100, conversions: 4, total_clicks: 20, total_impressions: 200 },
  channel_breakdown: [{ channel: 'Search', spend: 100, revenue: 200, conversions: 4, clicks: 20, roi: 100 }],
  recommendations: [
    { id: 'china-approve', title: 'Approve China search', channel: 'Search', reason: 'Strong results.' },
    { id: 'china-reject', title: 'Reject China social', channel: 'Social', reason: 'Weak results.' },
    { id: 'china-pending', title: 'Review China email', channel: 'Email', reason: 'Needs review.' },
  ],
  recommendation_statuses: { 'china-approve': 'approved', 'china-reject': 'rejected' },
};

const chileAnalysis = {
  client_analysis_id: 'chile-analysis',
  market: 'Chile',
  file_name: 'chile.csv',
  kpis: { total_spend: 400, total_revenue: 1000, roi: 150, conversions: 8, total_clicks: 40, total_impressions: 400 },
  channel_breakdown: [{ channel: 'Email', spend: 400, revenue: 1000, conversions: 8, clicks: 40, roi: 150 }],
  recommendations: [],
};

function historyEntry(analysis, overrides = {}) {
  return {
    id: analysis.client_analysis_id,
    market: analysis.market,
    fileName: analysis.file_name,
    createdAt: '2026-12-01T10:00:00.000Z',
    analysis,
    ...overrides,
  };
}

function seedHistory(entries, route = '/history') {
  localStorage.clear();
  localStorage.setItem('selectedMarket:demo-user', 'Chile');
  localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(chileAnalysis));
  localStorage.setItem('analysisHistory:demo-user', JSON.stringify(entries));
  window.history.replaceState({}, '', route);
}

function historySection() {
  return screen.getByLabelText('Analysis history');
}

function savedCards() {
  const section = screen.getByText(/Select 2-4 saved analyses/).closest('section');
  return within(section).getAllByRole('article');
}

function cardForFile(fileName) {
  return savedCards().find((card) => card.textContent.includes(fileName));
}

describe('Screen 5 - Analysis History', () => {
  beforeEach(() => {
    seedHistory([historyEntry(chinaAnalysis), historyEntry(chileAnalysis)]);
    vi.clearAllMocks();
    persistenceMocks.supabaseConfigured = false;
    persistenceMocks.saveAnalysisToDb.mockReset();
    persistenceMocks.saveAnalysisToDb.mockResolvedValue({ id: 'database-analysis-id' });
    getAnalysisHistory.mockResolvedValue({ analyses: [] });
    checkAiHealth.mockResolvedValue({ status: 'ok', ai_available: true });
    askQuestion.mockResolvedValue({ answer: 'The saved campaign remains on track.' });
    getRecommendationStatuses.mockImplementation(async (analysisId) => ({
      statuses: analysisId === 'china-analysis' ? chinaAnalysis.recommendation_statuses : {},
    }));
    getRecommendations.mockImplementation(async (analysis) => ({
      recommendations: analysis.recommendations || [],
    }));
    generateMarketIcpProfile.mockResolvedValue({
      status: 'insufficient_data',
      message: 'No audience evidence is available.',
    });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('shows saved cards with market, filename, date, KPIs, and approval summary', () => {
    seedHistory([
      historyEntry(chinaAnalysis, { recommendationStatuses: chinaAnalysis.recommendation_statuses }),
      historyEntry(chileAnalysis),
    ]);
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Analysis History' })).toBeTruthy();
    const history = historySection();
    const chinaCard = cardForFile('china.csv');
    const chileCard = cardForFile('chile.csv');
    expect(chinaCard).toBeTruthy();
    expect(chileCard).toBeTruthy();
    expect(within(chinaCard).getByText('china.csv')).toBeTruthy();
    expect(within(chinaCard).getByText('$100')).toBeTruthy();
    expect(within(chinaCard).getByText('$200')).toBeTruthy();
    expect(within(chinaCard).getByText('100.00%')).toBeTruthy();
    expect(within(chinaCard).getByText('1 Approved')).toBeTruthy();
    expect(within(chinaCard).getByText('1 Rejected')).toBeTruthy();
    expect(within(chileCard).getByRole('heading', { name: /Chile/ })).toBeTruthy();
    expect(history.textContent).not.toMatch(/NaN|Infinity|undefined/);
    expect(within(history).queryByText('Comparison (A vs B)')).toBeNull();
  });

  it('shows a useful empty state and Go to Step 1 action', async () => {
    seedHistory([]);
    render(<App />);

    expect(await screen.findByText('No saved analyses yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go to Step 1' }));
    expect(screen.getByRole('button', { name: 'Analyze Campaign Performance' })).toBeTruthy();
  });

  it('shows a retryable history error instead of the empty state when loading fails', async () => {
    seedHistory([]);
    getAnalysisHistory
      .mockRejectedValueOnce(new Error('database unavailable'))
      .mockResolvedValueOnce({ analyses: [] });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not load Analysis History. Please check your connection and retry.',
    );
    expect(screen.queryByText('No saved analyses yet')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No saved analyses yet')).toBeTruthy();
    expect(getAnalysisHistory).toHaveBeenCalledTimes(2);
  });

  it('merges legacy duplicate datasets on load and keeps the latest decisions', () => {
    const duplicateChina = {
      ...chinaAnalysis,
      client_analysis_id: 'china-analysis-rerun',
    };
    seedHistory([
      historyEntry(chinaAnalysis, {
        recommendationStatuses: { 'china-approve': 'approved' },
        createdAt: '2026-12-01T10:00:00.000Z',
      }),
      historyEntry(duplicateChina, {
        recommendationStatuses: { 'china-approve': 'rejected' },
        createdAt: '2026-12-02T10:00:00.000Z',
      }),
      historyEntry(chileAnalysis),
    ]);
    render(<App />);

    expect(savedCards().filter((card) => card.textContent.includes('china.csv'))).toHaveLength(1);
    const savedHistory = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    expect(savedHistory).toHaveLength(2);
    const chinaEntry = savedHistory.find((entry) => entry.market === 'China');
    expect(chinaEntry.id).toBe('china-analysis-rerun');
    expect(chinaEntry.recommendationStatuses).toEqual({
      'china-approve': 'rejected',
      'china-reject': 'rejected',
    });
  });

  it('keeps the sticky comparison CTA disabled below two and routes after two are selected', () => {
    const extraEntries = [
      historyEntry({ ...chileAnalysis, client_analysis_id: 'uk-analysis', market: 'United Kingdom (London)', file_name: 'uk.csv' }),
      historyEntry({ ...chileAnalysis, client_analysis_id: 'us-analysis', market: 'United States', file_name: 'us.csv' }),
    ];
    seedHistory([historyEntry(chinaAnalysis), historyEntry(chileAnalysis), ...extraEntries]);
    render(<App />);

    const history = historySection();
    const compareButtons = within(history).getAllByRole('button', { name: 'Compare' });
    const compareCta = () => screen.getByRole('button', { name: /Compare Selected \(\d+\)/ });

    expect(compareCta().textContent).toContain('(0)');
    expect(compareCta().disabled).toBe(true);
    fireEvent.click(compareCta());
    expect(screen.getByRole('heading', { name: 'Analysis History' })).toBeTruthy();

    fireEvent.click(compareButtons[0]);
    expect(compareCta().textContent).toContain('(1)');
    expect(compareCta().disabled).toBe(true);

    fireEvent.click(compareButtons[1]);
    expect(compareCta().textContent).toContain('(2)');
    expect(compareCta().disabled).toBe(false);
    fireEvent.click(compareButtons[2]);
    expect(compareCta().textContent).toContain('(3)');
    fireEvent.click(within(history).getAllByRole('button', { name: 'Selected' })[0]);
    expect(compareCta().textContent).toContain('(2)');
    fireEvent.click(within(history).getAllByRole('button', { name: 'Selected' })[0]);
    expect(compareCta().textContent).toContain('(1)');
    expect(compareCta().disabled).toBe(true);

    fireEvent.click(within(history).getAllByRole('button', { name: 'Compare' })[0]);
    fireEvent.click(within(history).getAllByRole('button', { name: 'Compare' })[1]);
    fireEvent.click(compareCta());
    expect(screen.getByRole('heading', { name: 'Analysis Comparison' })).toBeTruthy();
    expect(screen.queryByText(/Select at least 2 analyses to compare/)).toBeNull();
  });

  it('reopens the correct market analysis with chat history and saved decisions intact', async () => {
    seedHistory([
      historyEntry(chinaAnalysis, {
        recommendationStatuses: chinaAnalysis.recommendation_statuses,
      }),
      historyEntry(chileAnalysis),
    ]);
    render(<App />);

    const history = historySection();
    const chinaCard = cardForFile('china.csv');
    fireEvent.click(within(chinaCard).getByRole('button', { name: 'Reopen Analysis' }));

    expect(await screen.findByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();
    expect(screen.getByLabelText('Target Market').value).toBe('China');
    await screen.findByText('AI connected');
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'Which China campaign needs attention?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));
    expect(await screen.findByText('The saved campaign remains on track.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '3. Strategic Recommendations' }));
    const saveButton = await screen.findByRole('button', { name: /Save to Analysis History/ });
    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    expect(await screen.findByRole('heading', { name: 'Analysis History' }, { timeout: 5000 })).toBeTruthy();
    const savedChina = JSON.parse(localStorage.getItem('analysisHistory:demo-user'))
      .find((entry) => entry.id === 'china-analysis');
    expect(savedChina.chatMessages).toEqual([
      { role: 'user', content: 'Which China campaign needs attention?' },
      expect.objectContaining({ role: 'assistant', content: 'The saved campaign remains on track.' }),
    ]);

    fireEvent.click(within(cardForFile('chile.csv')).getByRole('button', { name: 'Reopen Analysis' }));
    expect(await screen.findByRole('heading', { name: /Performance Insights — Chile/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '5. Analysis History' }));
    const chinaReopened = cardForFile('china.csv');
    fireEvent.click(within(chinaReopened).getByRole('button', { name: 'Reopen Analysis' }));

    expect(await screen.findByRole('heading', { name: /Performance Insights — China/ })).toBeTruthy();
    expect(screen.getByText('Which China campaign needs attention?')).toBeTruthy();
    expect(screen.getByText('The saved campaign remains on track.')).toBeTruthy();
    expect(screen.getByText('$100.00')).toBeTruthy();
    expect(screen.queryByText('$400.00')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '3. Strategic Recommendations' }));
    expect(await screen.findByRole('button', { name: 'Saved to Analysis History' })).toBeTruthy();
    expect(screen.getAllByText('Approved').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rejected').length).toBeGreaterThan(0);
  });

  it('confirms deletion, cancels safely, and removes selected IDs from the CTA', async () => {
    seedHistory([historyEntry(chinaAnalysis), historyEntry(chileAnalysis)]);
    render(<App />);
    const history = historySection();
    const chinaCard = cardForFile('china.csv');

    fireEvent.click(within(chinaCard).getByRole('button', { name: 'Compare' }));
    fireEvent.click(within(chinaCard).getByRole('button', { name: 'Delete analysis china.csv' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Are you sure\?/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(cardForFile('china.csv')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Compare Selected \(1\)/ }).disabled).toBe(true);

    fireEvent.click(within(chinaCard).getByRole('button', { name: 'Delete analysis china.csv' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(cardForFile('chile.csv')).toBeTruthy());
    expect(screen.getByRole('button', { name: /Compare Selected \(0\)/ }).disabled).toBe(true);
    expect(deleteAnalysis).not.toHaveBeenCalled();

    const chileCard = cardForFile('chile.csv');
    fireEvent.click(within(chileCard).getByRole('button', { name: 'Delete analysis chile.csv' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No saved analyses yet')).toBeTruthy();
  });

  it('keeps a persisted entry when server deletion fails', async () => {
    seedHistory([]);
    getAnalysisHistory.mockResolvedValueOnce({
      analyses: [
        {
          id: 'database-china-id',
          file_name: chinaAnalysis.file_name,
          created_at: '2026-12-01T10:00:00.000Z',
          raw_response: chinaAnalysis,
        },
      ],
    });
    deleteAnalysis.mockRejectedValueOnce(new Error('database unavailable'));
    render(<App />);

    await waitFor(() => expect(cardForFile('china.csv')).toBeTruthy());
    const chinaCard = cardForFile('china.csv');
    fireEvent.click(within(chinaCard).getByRole('button', { name: 'Delete analysis china.csv' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(deleteAnalysis).toHaveBeenCalledWith('database-china-id', 'demo-user');
    expect((await screen.findByRole('alert')).textContent).toContain('Delete failed, please retry');
    expect(cardForFile('china.csv')).toBeTruthy();
    const savedEntry = JSON.parse(localStorage.getItem('analysisHistory:demo-user'))
      .find((entry) => entry.fileName === 'china.csv');
    expect(savedEntry.persisted).toBe(true);
    expect(savedEntry.persistedId).toBe('database-china-id');
  });

  it('marks a history save as persisted only after the database confirms it', async () => {
    seedHistory([], '/recommendations');
    localStorage.setItem('selectedMarket:demo-user', 'China');
    localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(chinaAnalysis));
    persistenceMocks.supabaseConfigured = true;
    getRecommendations.mockResolvedValue({ recommendations: chinaAnalysis.recommendations });
    render(<App />);

    const saveButton = await screen.findByRole('button', { name: /Save to Analysis History/ });
    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    expect(await screen.findByRole('heading', { name: 'Analysis History' })).toBeTruthy();

    const savedEntry = JSON.parse(localStorage.getItem('analysisHistory:demo-user'))[0];
    expect(persistenceMocks.saveAnalysisToDb).toHaveBeenCalledTimes(1);
    expect(savedEntry.persisted).toBe(true);
    expect(savedEntry.persistedId).toBe('database-analysis-id');
    expect(savedEntry.saving).toBe(false);
    expect(savedEntry.saveError).toBeNull();
  });

  it('marks a failed history save as local and exposes the save error', async () => {
    seedHistory([], '/recommendations');
    localStorage.setItem('selectedMarket:demo-user', 'China');
    localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(chinaAnalysis));
    persistenceMocks.supabaseConfigured = true;
    persistenceMocks.saveAnalysisToDb.mockRejectedValueOnce(new Error('database unavailable'));
    getRecommendations.mockResolvedValue({ recommendations: chinaAnalysis.recommendations });
    render(<App />);

    const saveButton = await screen.findByRole('button', { name: /Save to Analysis History/ });
    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);

    expect(await screen.findByRole('heading', { name: 'Analysis History' })).toBeTruthy();
    const card = cardForFile('china.csv');
    expect(within(card).getByRole('alert').textContent).toContain('Failed to save');
    const savedEntry = JSON.parse(localStorage.getItem('analysisHistory:demo-user'))[0];
    expect(savedEntry.persisted).toBe(false);
    expect(savedEntry.saving).toBe(false);
    expect(savedEntry.saveError).toBe('Failed to save');
  });

  it('updates rather than duplicates the saved history entry on repeat save', async () => {
    seedHistory([], '/recommendations');
    localStorage.setItem('selectedMarket:demo-user', 'China');
    localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(chinaAnalysis));
    getRecommendations.mockResolvedValue({ recommendations: chinaAnalysis.recommendations });
    render(<App />);

    const saveButton = await screen.findByRole('button', { name: /Save to Analysis History/ });
    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    expect(await screen.findByRole('heading', { name: 'Analysis History' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('analysisHistory:demo-user'))).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: '3. Strategic Recommendations' }));
    expect(await screen.findByRole('button', { name: 'Saved to Analysis History' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('analysisHistory:demo-user'))).toHaveLength(1);
  });

  it('updates an existing same-file history entry when a rerun has a new analysis ID', async () => {
    const rerunAnalysis = {
      ...chinaAnalysis,
      client_analysis_id: 'china-analysis-rerun',
    };
    seedHistory([historyEntry(chinaAnalysis)], '/recommendations');
    localStorage.setItem('selectedMarket:demo-user', 'China');
    localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(rerunAnalysis));
    getRecommendations.mockResolvedValue({ recommendations: rerunAnalysis.recommendations });
    render(<App />);

    const saveButton = await screen.findByRole('button', { name: /Save to Analysis History/ });
    await waitFor(() => expect(saveButton.disabled).toBe(false));
    fireEvent.click(saveButton);
    expect(await screen.findByRole('heading', { name: 'Analysis History' })).toBeTruthy();

    const savedHistory = JSON.parse(localStorage.getItem('analysisHistory:demo-user'));
    expect(savedHistory).toHaveLength(1);
    expect(savedHistory[0].id).toBe('china-analysis-rerun');
    expect(savedHistory[0].recommendationStatuses).toEqual(chinaAnalysis.recommendation_statuses);
  });
});
