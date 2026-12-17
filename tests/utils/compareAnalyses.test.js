import { describe, expect, it } from 'vitest';
import { compareAnalyses } from '../../src/utils/compareAnalyses';

function makeEntry({
  id,
  market,
  spend = 100,
  revenue = 250,
  conversions = 10,
  clicks = 50,
  impressions = 500,
  campaignData = [],
  channelData = [],
  dateRange = '',
  rowsCount = 0,
  currency,
} = {}) {
  return {
    id,
    market,
    fileName: `${id}.csv`,
    currency,
    dateRange,
    rowsCount,
    normalized: {
      kpis: {
        totalSpend: spend,
        totalRevenue: revenue,
        conversions,
        clicks,
        impressions,
      },
      campaignData,
      channelData,
    },
  };
}

describe('compareAnalyses', () => {
  it('is deterministic for the same input', () => {
    const entries = [
      makeEntry({ id: 'china', market: 'China', spend: 100, revenue: 469 }),
      makeEntry({ id: 'uk', market: 'United Kingdom (London)', spend: 100, revenue: 200 }),
    ];
    const first = compareAnalyses(entries);
    const second = compareAnalyses(entries);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(JSON.stringify(entries)).toBe(JSON.stringify([
      makeEntry({ id: 'china', market: 'China', spend: 100, revenue: 469 }),
      makeEntry({ id: 'uk', market: 'United Kingdom (London)', spend: 100, revenue: 200 }),
    ]));
  });

  it('picks the highest ROI as overall winner and reports the delta', () => {
    const result = compareAnalyses([
      makeEntry({ id: 'china', market: 'China', spend: 100, revenue: 469 }),
      makeEntry({ id: 'uk', market: 'United Kingdom (London)', spend: 100, revenue: 200 }),
    ]);

    expect(result.status).toBe('ok');
    expect(result.overallWinner).toBe('china');
    expect(result.metricWinners.roi).toBe('china');
    expect(result.overallWinnerReason).toBe(
      'China is performing best - 369% ROI vs UK 100% (+269% better)',
    );
    expect(result.deltas.find((delta) => delta.metric === 'roi').vsWinner).toBe('+269%');
    expect(result.warnings).toContain('Currency differs - compare ratios, not absolute values');
  });

  it('does not pick the highest revenue when its ROI is lower', () => {
    const result = compareAnalyses([
      makeEntry({ id: 'china', market: 'China', spend: 100, revenue: 250 }),
      makeEntry({ id: 'us', market: 'United States', spend: 1000, revenue: 1500 }),
    ]);
    expect(result.overallWinner).toBe('china');
  });

  it('returns a tie when the top ROI is equal', () => {
    const result = compareAnalyses([
      makeEntry({ id: 'china', market: 'China', spend: 100, revenue: 250 }),
      makeEntry({ id: 'uk', market: 'United Kingdom (London)', spend: 200, revenue: 500 }),
    ]);
    expect(result.status).toBe('tie');
    expect(result.overallWinner).toBe('tie');
    expect(result.metricWinners.roi).toBe('tie');
    expect(result.overallWinnerReason).toBe('Tie - Both have 150% ROI');
    expect(result.deltas.find((delta) => delta.metric === 'roi').winner).toBe('tie');
    expect(result.deltas.find((delta) => delta.metric === 'roi').vsWinner).toBe('Tie');
  });

  it('returns cannot_determine when every ROI is null', () => {
    const result = compareAnalyses([
      makeEntry({ id: 'china', market: 'China', spend: 0, revenue: 50 }),
      makeEntry({ id: 'uk', market: 'United Kingdom (London)', spend: 0, revenue: 80 }),
    ]);
    expect(result.status).toBe('cannot_determine');
    expect(result.overallWinner).toBeNull();
    expect(result.metricWinners.roi).toBeNull();
    expect(result.overallWinnerReason).toBe('Winner cannot be determined - ROI data missing');
  });

  it('keeps zero-spend ratios as null and never makes zero spend the lowest-spend winner', () => {
    const result = compareAnalyses([
      makeEntry({ id: 'zero', market: 'Chile', spend: 0, revenue: 50, conversions: 5, clicks: 10 }),
      makeEntry({ id: 'china', market: 'China', spend: 100, revenue: 250 }),
    ]);
    const zero = result.entries.find((entry) => entry.id === 'zero');
    expect(zero.kpis.roi).toBeNull();
    expect(zero.kpis.roas).toBeNull();
    expect(zero.kpis.cpa).toBeNull();
    expect(zero.kpis.cpc).toBeNull();
    expect(result.overallWinner).toBe('china');
    expect(result.metricWinners.spend).toBe('china');
  });

  it('keeps ROI -100% as a valid value when revenue is zero', () => {
    const result = compareAnalyses([
      makeEntry({ id: 'loss', market: 'China', spend: 100, revenue: 0 }),
      makeEntry({ id: 'other', market: 'Chile', spend: 100, revenue: 10 }),
    ]);
    expect(result.entries.find((entry) => entry.id === 'loss').kpis.roi).toBe(-100);
  });

  it('returns null for CPC/conversion rate when clicks are zero and CPA when conversions are zero', () => {
    const result = compareAnalyses([
      makeEntry({ id: 'no-clicks', market: 'China', clicks: 0, conversions: 0 }),
      makeEntry({ id: 'other', market: 'Chile' }),
    ]);
    const kpis = result.entries.find((entry) => entry.id === 'no-clicks').kpis;
    expect(kpis.cpc).toBeNull();
    expect(kpis.conversionRate).toBeNull();
    expect(kpis.cpa).toBeNull();
  });

  it('warns when date ranges differ and exposes date range and row count', () => {
    const result = compareAnalyses([
      makeEntry({ id: 'a', market: 'China', dateRange: 'Jan 1 - Jan 7', rowsCount: 7 }),
      makeEntry({ id: 'b', market: 'Chile', dateRange: 'Jan 1 - Jan 30', rowsCount: 30 }),
    ]);
    expect(result.warnings).toContain('Date ranges differ, compare ratios instead of absolute Spend / Revenue');
    expect(result.entries[0].dateRange).toBe('Jan 1 - Jan 7');
    expect(result.entries[0].rowsCount).toBe(7);
  });

  it('calculates best and worst campaign/channel by ROI', () => {
    const result = compareAnalyses([
      makeEntry({
        id: 'china',
        market: 'China',
        campaignData: [
          { campaign: 'Luxury Search', spend: 100, revenue: 400 },
          { campaign: 'Broad Social', spend: 100, revenue: 80 },
          { campaign: 'Zero Spend', spend: 0, revenue: 50 },
        ],
        channelData: [
          { channel: 'Search', spend: 100, revenue: 400 },
          { channel: 'Social', spend: 100, revenue: 80 },
        ],
      }),
      makeEntry({ id: 'uk', market: 'United Kingdom (London)' }),
    ]);
    const china = result.entries.find((entry) => entry.id === 'china');
    expect(china.bestCampaign.name).toBe('Luxury Search');
    expect(china.bestCampaign.roi).toBe(300);
    expect(china.worstCampaign.name).toBe('Broad Social');
    expect(china.worstCampaign.roi).toBe(-20);
    expect(china.bestChannel.name).toBe('Search');
    expect(china.worstChannel.name).toBe('Social');
  });
});
