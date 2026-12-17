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
  getSampleInsights,
  saveRecommendationStatus,
} from '../../src/services/api';

vi.mock('../../src/services/api', () => ({
  analyzeFile: vi.fn(),
  askQuestion: vi.fn(),
  checkAiHealth: vi.fn(),
  deleteAnalysis: vi.fn(async () => ({ success: true })),
  generateMarketIcpProfile: vi.fn(async () => ({
    status: 'insufficient_data',
    message: 'No audience evidence is available.',
  })),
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

const CSV_HEADER = 'date,campaign,channel,spend,revenue,clicks,conversions,impressions';
const VALID_CSV = [
  CSV_HEADER,
  '2026-04-01,Spring Atelier,Search,1500,3500,70,7,700',
  '2026-04-02,Retargeting,Social,1000,1500,50,5,500',
].join('\n');

function analysisFor(market = 'China', overrides = {}) {
  return {
    client_analysis_id: `${market}-analysis`,
    market,
    file_name: `${market.toLowerCase().replace(/\W+/g, '-')}.csv`,
    kpis: {
      total_spend: 2500,
      total_revenue: 5000,
      roi: 100,
      conversions: 12,
      total_clicks: 120,
      total_impressions: 1200,
      ctr: 10,
    },
    channel_breakdown: [
      { channel: 'Search', spend: 1500, revenue: 3500, conversions: 7, clicks: 70, roi: 133.33 },
      { channel: 'Social', spend: 1000, revenue: 1500, conversions: 5, clicks: 50, roi: 50 },
    ],
    weeklyTrend: [
      { date: '2026-04-01', spend: 1500, revenue: 3500, conversions: 7, clicks: 70, impressions: 700 },
      { date: '2026-04-02', spend: 1000, revenue: 1500, conversions: 5, clicks: 50, impressions: 500 },
    ],
    ...overrides,
  };
}

function seedScreen2({ analysis = analysisFor(), csv = VALID_CSV, history = [] } = {}) {
  localStorage.setItem('selectedMarket:demo-user', analysis.market || 'China');
  localStorage.setItem('lastAnalysis:demo-user', JSON.stringify(analysis));
  localStorage.setItem('marketing_upload', JSON.stringify({
    name: 'campaign.csv',
    size: csv.length,
    type: 'text/csv',
    lastModified: 1,
    content: csv,
  }));
  localStorage.setItem('analysisHistory:demo-user', JSON.stringify(history));
  window.history.replaceState({}, '', '/results');
}

function metricRegion() {
  return screen.getByRole('region', { name: 'Campaign performance metrics' });
}

function renderedText() {
  return document.body.textContent || '';
}

describe('Screen 2 - Performance Insights & Ask AMIA', () => {
  beforeEach(() => {
    localStorage.clear();
    seedScreen2();
    checkAiHealth.mockResolvedValue({ status: 'ok', ai_available: true });
    askQuestion.mockResolvedValue({ answer: 'Search generated $3,500 in revenue.' });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('renders four calculated KPIs with currency and count formatting', async () => {
    render(<App />);
    const metrics = metricRegion();

    await screen.findByText('AI connected');
    expect(within(metrics).getByText('Total Spend')).toBeTruthy();
    expect(within(metrics).getByText('Total Revenue')).toBeTruthy();
    expect(within(metrics).getByText('Overall ROI')).toBeTruthy();
    expect(within(metrics).getByText('Conversions')).toBeTruthy();
    expect(within(metrics).getByText('$2,500.00')).toBeTruthy();
    expect(within(metrics).getByText('$5,000.00')).toBeTruthy();
    expect(within(metrics).getByText('100.00%')).toBeTruthy();
    expect(within(metrics).getByText('12')).toBeTruthy();
    expect(within(metrics).queryByText(/CTR/)).toBeNull();
  });

  it.each([
    ['zero spend with revenue', '2026-04-01,Zero Spend,Search,0,100,10,2,100', 'N/A'],
    ['zero spend and zero revenue', '2026-04-01,Empty,Search,0,0,0,0,0', 'N/A'],
    ['zero conversions', '2026-04-01,No Conversions,Search,100,200,10,0,100', '0'],
  ])('does not render NaN or Infinity for %s', async (_case, row, expectedConversions) => {
    seedScreen2({ csv: `${CSV_HEADER}\n${row}` });
    render(<App />);

    await screen.findByText('AI connected');
    expect(renderedText()).not.toMatch(/NaN|Infinity/i);
    expect(within(metricRegion()).getByText(expectedConversions)).toBeTruthy();
    if (row.includes('Zero Spend') || row.includes('Empty')) {
      expect(within(metricRegion()).getByText('N/A')).toBeTruthy();
    }
  });

  it('renders safe empty KPI values and chart empty states for an empty dataset', async () => {
    seedScreen2({
      analysis: analysisFor('China', {
        kpis: { total_spend: 0, total_revenue: 0, roi: null, conversions: 0 },
        channel_breakdown: [],
        weeklyTrend: [],
      }),
      csv: '',
    });
    render(<App />);

    await screen.findByText('AI connected');
    expect(renderedText()).not.toMatch(/NaN|Infinity/i);
    expect(within(metricRegion()).getAllByText('$0.00')).toHaveLength(2);
    expect(within(metricRegion()).getByText('N/A')).toBeTruthy();
    expect(within(metricRegion()).getByText('0')).toBeTruthy();
    expect(screen.getByText('No channel revenue data is available for this analysis.')).toBeTruthy();
    expect(screen.getByText('No campaign ROI data is available for this analysis.')).toBeTruthy();
  });

  it('shows channel and campaign ROI charts using the selected analysis data', async () => {
    render(<App />);

    await screen.findByText('AI connected');
    expect(screen.getByRole('heading', { name: 'Channel Performance' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Campaign ROI Breakdown' })).toBeTruthy();
    expect(screen.getByText(/Search had the highest revenue/)).toBeTruthy();
    expect(screen.getByText(/Spring Atelier had the highest ROI/)).toBeTruthy();
  });

  it('switches chart and KPI data when the selected market has a saved analysis', async () => {
    const usAnalysis = analysisFor('United States', {
      kpis: { total_spend: 700, total_revenue: 2100, roi: 200, conversions: 9 },
      channel_breakdown: [{ channel: 'US Email', spend: 700, revenue: 2100, conversions: 9 }],
      weeklyTrend: [{ date: '2026-05-01', spend: 700, revenue: 2100, conversions: 9 }],
    });
    seedScreen2({
      history: [{
        id: 'us-saved-analysis',
        market: 'United States',
        fileName: 'us.csv',
        analysis: usAnalysis,
      }],
    });
    render(<App />);
    await screen.findByText('AI connected');

    fireEvent.change(screen.getByLabelText('Target Market'), {
      target: { value: 'United States' },
    });

    await waitFor(() => {
      expect(within(metricRegion()).getByText('$700.00')).toBeTruthy();
      expect(screen.getByText(/US Email recorded \$2,100(?:\.00)? in revenue/)).toBeTruthy();
    });
    expect(within(metricRegion()).queryByText('$2,500.00')).toBeNull();
    expect(screen.queryByText(/Search had the highest revenue/)).toBeNull();
  });

  it('opens Ask AMIA by default and can close and reopen it without changing KPIs', async () => {
    render(<App />);
    await screen.findByText('AI connected');
    const metrics = metricRegion();
    const originalSpend = within(metrics).getByText('$2,500.00');
    expect(screen.getByRole('region', { name: 'Ask AMIA about China campaign performance' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close AMIA chat' }));
    expect(screen.queryByRole('region', { name: 'Ask AMIA about China campaign performance' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ask AMIA chat closed. Open chat' })).toBeTruthy();
    expect(within(metricRegion()).getByText('$2,500.00')).toBe(originalSpend);

    fireEvent.click(screen.getByRole('button', { name: 'Ask AMIA chat closed. Open chat' }));
    expect(screen.getByRole('region', { name: 'Ask AMIA about China campaign performance' })).toBeTruthy();
    expect(within(metricRegion()).getByText('$2,500.00')).toBeTruthy();
  });

  it('blocks empty and whitespace-only questions', async () => {
    render(<App />);
    await screen.findByText('AI connected');
    const input = screen.getByPlaceholderText(/Ask AMIA about this analysis/);
    const send = screen.getByRole('button', { name: 'Send Message' });
    expect(send.disabled).toBe(true);

    fireEvent.change(input, { target: { value: '   ' } });
    expect(send.disabled).toBe(true);
    fireEvent.click(send);
    expect(askQuestion).not.toHaveBeenCalled();
  });

  it('automatically sends a suggested question and renders the user and grounded answer', async () => {
    render(<App />);
    await screen.findByText('AI connected');
    fireEvent.click(screen.getByRole('button', { name: /Which campaign needs attention/ }));

    expect(await screen.findByText('Search generated $3,500 in revenue.')).toBeTruthy();
    expect(askQuestion).toHaveBeenCalledWith(
      'Which campaign needs attention?',
      expect.objectContaining({ market: 'China' }),
    );
    expect(
      within(screen.getByRole('region', { name: 'Ask AMIA about China campaign performance' }))
        .getAllByText('Which campaign needs attention?'),
    ).toHaveLength(2);
  });

  it('renders Ask AMIA markdown and removes source citations without changing currency', async () => {
    askQuestion.mockResolvedValue({
      answer: '### Summary\n\n**Revenue:** ¥5,329.12 (source: campaign_breakdown[13].revenue)\nMore details\n\n- First point\n- Second point\n\n1. Numbered point\n2. Next point\n\n<img src=x onerror=alert(1)>',
    });
    render(<App />);
    await screen.findByText('AI connected');
    fireEvent.click(screen.getByRole('button', { name: /Which campaign needs attention/ }));

    expect(await screen.findByRole('heading', { name: 'Summary', level: 3 })).toBeTruthy();
    expect(await screen.findByText('Revenue:', { selector: 'strong' })).toBeTruthy();
    expect(screen.getByText(/¥5,329\.12/)).toBeTruthy();
    expect(document.querySelector('ul')).toBeTruthy();
    expect(document.querySelector('ol')).toBeTruthy();
    expect(document.querySelector('br')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
    expect(document.body.textContent).not.toContain('**');
    expect(document.body.textContent).not.toContain('source:');
    expect(document.body.textContent).not.toContain('campaign_breakdown');
  });

  it('shows a clean retry message after API failure and retries the same question', async () => {
    askQuestion
      .mockRejectedValueOnce(new Error('backend unavailable'))
      .mockRejectedValueOnce(new Error('backend still unavailable'))
      .mockResolvedValueOnce({ answer: 'Search generated $3,500 in revenue.' });
    render(<App />);
    await screen.findByText('AI connected');
    const panel = screen.getByRole('region', { name: 'Ask AMIA about China campaign performance' });
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'How much did Search generate?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(await screen.findByText('Something went wrong, please retry')).toBeTruthy();
    expect(within(panel).getAllByText('Something went wrong, please retry')).toHaveLength(1);
    expect(within(panel).getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
    expect(screen.queryByText('$999')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(askQuestion).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(within(panel).getAllByText('Something went wrong, please retry')).toHaveLength(1);
    expect(within(panel).getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Search generated $3,500 in revenue.')).toBeTruthy();
    expect(askQuestion).toHaveBeenCalledTimes(3);
    expect(askQuestion.mock.calls[0][0]).toBe(askQuestion.mock.calls[1][0]);
    expect(askQuestion.mock.calls[1][0]).toBe(askQuestion.mock.calls[2][0]);
    expect(within(panel).queryByText('Something went wrong, please retry')).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(within(panel).getAllByText('How much did Search generate?')).toHaveLength(1);
  });

  it('shows unverified numbers with a soft warning and a retry action', async () => {
    const analysis = analysisFor('China', {
      kpis: { total_spend: 2500, total_revenue: 9700, roi: 288, conversions: 12 },
      channel_breakdown: [
        { channel: 'Spring Sale', spend: 2500, revenue: 9700, roi: 288 },
      ],
      weeklyTrend: [],
    });
    seedScreen2({ analysis, csv: '' });
    askQuestion.mockResolvedValue({ answer: 'Revenue 999999 (fake).' });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<App />);
    await screen.findByText('AI connected');
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'Which campaign needs attention?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(await screen.findByText('Revenue 999999 (fake).')).toBeTruthy();
    expect(warning).toHaveBeenCalledWith(
      'Ask AMIA answer contains numeric claims with unverified attribution.',
      expect.objectContaining({
        numbers: [expect.objectContaining({ token: '999999', value: 999999 })],
      }),
    );
    expect(await screen.findByText('Numbers could not be fully verified')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
  });

  it('accepts currency formatting, separators, and rounded analysis values', async () => {
    const analysis = analysisFor('China', {
      kpis: {
        total_spend: 2500,
        total_revenue: 9700,
        roi: 351.159,
        conversions: 12,
      },
      channel_breakdown: [
        { channel: 'Spring Sale', spend: 2500, revenue: 9700, roi: 351.159 },
      ],
      weeklyTrend: [],
    });
    seedScreen2({ analysis, csv: '' });
    askQuestion.mockResolvedValue({
      answer: 'Spring Sale generated ¥9,700 revenue with an ROI of 351.16%.',
    });
    render(<App />);
    await screen.findByText('AI connected');
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'Which campaign needs attention?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(
      await screen.findByText('Spring Sale generated ¥9,700 revenue with an ROI of 351.16%.'),
    ).toBeTruthy();
    expect(screen.queryByText('Numbers could not be fully verified')).toBeNull();
  });

  it('accepts formatted spend that matches the supplied analysis value', async () => {
    const analysis = analysisFor('China', {
      kpis: { total_spend: 2500, total_revenue: 5000, roi: 100, conversions: 12 },
      weeklyTrend: [],
    });
    seedScreen2({ analysis, csv: '' });
    askQuestion.mockResolvedValue({ answer: 'Total spend was $2,500.' });
    render(<App />);
    await screen.findByText('AI connected');
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'How much did the campaign spend?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(await screen.findByText('Total spend was $2,500.')).toBeTruthy();
    expect(screen.queryByText('Numbers could not be fully verified')).toBeNull();
  });

  it('flags campaign spend when the number only matches the overall KPI', async () => {
    const analysis = analysisFor('China', {
      kpis: { total_spend: 300, total_revenue: 750, roi: 150, conversions: 10 },
      channel_breakdown: [
        { channel: 'Social', spend: 200, revenue: 250, conversions: 4, roi: 25 },
      ],
      campaign_breakdown: [
        {
          campaign: 'Gift Set Retargeting',
          channel: 'Social',
          spend: 200,
          revenue: 250,
          conversions: 4,
          roi: 25,
        },
      ],
      weeklyTrend: [],
    });
    seedScreen2({ analysis, csv: '' });
    askQuestion.mockResolvedValue({
      answer: 'Gift Set Retargeting spent $300.',
    });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<App />);
    await screen.findByText('AI connected');
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'How much did Gift Set Retargeting spend?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(await screen.findByText('Gift Set Retargeting spent $300.')).toBeTruthy();
    expect(await screen.findByText('Numbers could not be fully verified')).toBeTruthy();
    expect(warning).toHaveBeenCalledWith(
      'Ask AMIA answer contains numeric claims with unverified attribution.',
      expect.objectContaining({
        numbers: [expect.objectContaining({ token: '300', value: 300, entity: 'Gift Set Retargeting', field: 'spend' })],
      }),
    );
  });

  it('accepts a campaign figure and a separate matching overall KPI', async () => {
    const analysis = analysisFor('China', {
      kpis: { total_spend: 300, total_revenue: 750, roi: 150, conversions: 10 },
      channel_breakdown: [
        { channel: 'Social', spend: 200, revenue: 250, conversions: 4, roi: 25 },
      ],
      campaign_breakdown: [
        {
          campaign: 'Gift Set Retargeting',
          channel: 'Social',
          spend: 200,
          revenue: 250,
          conversions: 4,
          roi: 25,
        },
      ],
      weeklyTrend: [],
    });
    seedScreen2({ analysis, csv: '' });
    askQuestion.mockResolvedValue({
      answer: 'Gift Set Retargeting spent $200. Total spend is $300.',
    });
    render(<App />);
    await screen.findByText('AI connected');
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'Compare campaign and total spend.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(await screen.findByText('Gift Set Retargeting spent $200. Total spend is $300.')).toBeTruthy();
    expect(screen.queryByText('Numbers could not be fully verified')).toBeNull();
  });

  it('accepts text-only advice without requiring numeric evidence', async () => {
    askQuestion.mockResolvedValue({
      answer: '1. Prioritize the campaign with the strongest observed conversion intent.\n2. Review performance again next week.',
    });
    render(<App />);
    await screen.findByText('AI connected');
    fireEvent.change(screen.getByPlaceholderText(/Ask AMIA about this analysis/), {
      target: { value: 'Which campaign should I prioritize?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));

    expect(await screen.findByText(/Prioritize the campaign with the strongest observed conversion intent/)).toBeTruthy();
    expect(await screen.findByText(/Review performance again next week/)).toBeTruthy();
    expect(screen.queryByText('Numbers could not be fully verified')).toBeNull();
  });

  it('shows a typing indicator and serializes rapid chat submissions', async () => {
    let resolveFirstAnswer;
    askQuestion
      .mockImplementationOnce(() => new Promise((resolve) => {
        resolveFirstAnswer = resolve;
      }))
      .mockResolvedValueOnce({ answer: 'Second response.' });
    render(<App />);
    await screen.findByText('AI connected');

    const input = screen.getByPlaceholderText(/Ask AMIA about this analysis/);
    fireEvent.change(input, { target: { value: 'First question?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));
    expect((await screen.findByRole('status')).textContent).toContain('AMIA is thinking');
    expect(input.disabled).toBe(true);
    expect(screen.getByRole('button', { name: /Thinking/ }).disabled).toBe(true);
    const suggestedQuestion = screen.getByRole('button', { name: /Which campaign needs attention/ });
    expect(suggestedQuestion.disabled).toBe(true);
    fireEvent.click(suggestedQuestion);
    fireEvent.click(screen.getByRole('button', { name: /Thinking/ }));
    expect(askQuestion).toHaveBeenCalledTimes(1);

    fireEvent.change(input, { target: { value: 'Second question?' } });
    expect(askQuestion).toHaveBeenCalledTimes(1);
    resolveFirstAnswer({ answer: 'First response.' });
    expect(await screen.findByText('First response.')).toBeTruthy();

    fireEvent.change(input, { target: { value: 'Second question?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Message' }));
    expect(await screen.findByText('Second response.')).toBeTruthy();
    const chatText = screen.getByRole('region', { name: 'Ask AMIA about China campaign performance' }).textContent;
    expect(chatText.indexOf('First response.')).toBeLessThan(chatText.indexOf('Second response.'));
    expect(input.disabled).toBe(false);
  });

  it('reports a configured AI service as available', async () => {
    render(<App />);
    expect(await screen.findByText('AI connected')).toBeTruthy();
    expect(checkAiHealth).toHaveBeenCalledTimes(1);
    expect(screen.getByPlaceholderText(/Ask AMIA about this analysis/).disabled).toBe(false);
  });

  it('disables chat but leaves KPIs usable when the backend reports a missing AI key', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    checkAiHealth.mockResolvedValue({ status: 'ok', ai_available: false });
    render(<App />);

    expect(await screen.findByText('AI unavailable')).toBeTruthy();
    expect(screen.getByPlaceholderText(/Ask AMIA about this analysis/).disabled).toBe(true);
    expect(within(metricRegion()).getByText('$2,500.00')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/AI is currently unavailable/i);
    expect(warning).toHaveBeenCalledWith(
      expect.stringContaining('not configured.'),
    );
  });

  it('fails closed when the health endpoint fails', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    checkAiHealth.mockRejectedValue(new Error('health request failed'));
    render(<App />);

    expect(await screen.findByText('AI unavailable')).toBeTruthy();
    expect(screen.getByPlaceholderText(/Ask AMIA about this analysis/).disabled).toBe(true);
    expect(warning).toHaveBeenCalled();
    expect(within(metricRegion()).getByText('$2,500.00')).toBeTruthy();
  });

  it('handles a health-check timeout without waiting 30 seconds or crashing', async () => {
    checkAiHealth.mockRejectedValue(Object.assign(new Error('timeout'), { code: 'ECONNABORTED' }));
    render(<App />);

    expect(await screen.findByText('AI unavailable')).toBeTruthy();
    expect(within(metricRegion()).getByText('$2,500.00')).toBeTruthy();
  }, 10000);

  it('shows the recommendations CTA with chat open and navigates to Step 3', async () => {
    render(<App />);
    await screen.findByText('AI connected');
    expect(screen.getByRole('region', { name: 'Ask AMIA about China campaign performance' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Proceed to Recommendations/ }));

    expect(await screen.findByRole('heading', { name: /Strategic Recommendations/ })).toBeTruthy();
    expect(window.location.pathname).toBe('/recommendations');
  });

  it('redirects direct Step 2 visits to Step 1 when no dataset exists', async () => {
    localStorage.clear();
    window.history.replaceState({}, '', '/results');
    render(<App />);

    expect(await screen.findByText('Configure Market & Campaign Dataset')).toBeTruthy();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
  });
});
