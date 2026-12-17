import { describe, expect, it } from 'vitest';
import {
  mapRecommendationsToExportRows,
  RECOMMENDATION_EXPORT_HEADERS,
  toCsvString,
} from '../../src/utils/csvExport';
import {
  aggregateInsightsCsvRows,
  normalizeDateValue,
  parseInsightsCsv,
} from '../../src/utils/insightsData';
import { formatCsvDateAsText, formatExportDate } from '../../src/utils/formatters';
import { validateMarketingCsvColumns, validateMarketingCsvText } from '../../src/utils/validation';
import { getRecommendationStatusLabel, normalizeRecommendationStatus } from '../../src/utils/status';
import { createSampleMarketingCsv } from '../../src/utils/sampleMarketingCsv';
import { REQUIRED_MARKETING_COLUMNS } from '../../src/utils/validation';
import {
  getAnalysisScope,
  getRecommendationIdsForScope,
  scopeRecommendationId,
} from '../../src/utils/recommendationScope';

describe('CSV export', () => {
  it('exports all recommendations with session status and grounded metrics', () => {
    const recommendations = [
      { id: 'rec-1', title: 'Increase Meta Budget', channel: 'Meta', priority: 'High', spend: 100, revenue: 250, action: 'Increase the budget.' },
      { id: 'rec-2', title: 'Pause LinkedIn', channel: 'LinkedIn', priority: 'Medium', spend: 80, revenue: 40, action: 'Reduce the budget.' },
      { id: 'rec-3', title: 'Keep YouTube', channel: 'YouTube', priority: 'Low', spend: 50, revenue: 100, action: 'Keep current spend.' },
    ];

    const rows = mapRecommendationsToExportRows(recommendations, {
      'rec-1': 'applied',
      'rec-2': 'rejected',
    });
    const csv = toCsvString(rows, RECOMMENDATION_EXPORT_HEADERS);

    expect(csv.split('\n')).toEqual([
      'title,channel,priority,status,spend,revenue,roas,action',
      'Increase Meta Budget,Meta,High,Applied,100,250,2.5,Increase the budget.',
      'Pause LinkedIn,LinkedIn,Medium,Rejected,80,40,0.5,Reduce the budget.',
      'Keep YouTube,YouTube,Low,Pending,50,100,2,Keep current spend.',
    ]);
  });

  it('exports selected source columns with CSV escaping', () => {
    const csv = toCsvString(
      [{ Date: '2026-04-01', Campaign: 'Spring, Sale' }],
      ['Date', 'Campaign'],
    );

    expect(csv).toBe('Date,Campaign\n2026-04-01,"Spring, Sale"');
  });
});

describe('Insights CSV data', () => {
  it('normalizes dates and aggregates filtered source rows by date and channel', () => {
    const parsed = parseInsightsCsv(
      'date,campaign,channel,spend,revenue,clicks,conversions,impressions\n' +
        '2026-04-01,Spring,Meta,100,250,20,4,1000\n' +
        '04/01/2026,Spring,Google,50,125,10,2,500\n' +
        '2026-04-02,Spring,Meta,75,150,15,3,750',
    );
    const data = aggregateInsightsCsvRows(parsed.rows.filter((row) => row.date === '2026-04-01'));

    expect(normalizeDateValue('04/01/2026')).toBe('2026-04-01');
    expect(formatExportDate('2026-04-01')).toBe('04/01/26');
    expect(formatCsvDateAsText('2026-04-01')).toBe("'04/01/26");
    expect(normalizeDateValue(formatExportDate('2026-04-01'))).toBe('2026-04-01');
    expect(parsed.error).toBeNull();
    expect(data.weeklyTrend).toHaveLength(1);
    expect(data.weeklyTrend[0]).toMatchObject({ spend: 150, revenue: 375, clicks: 30 });
    expect(data.channelData.map((channel) => channel.channel)).toEqual(['Meta', 'Google']);
    expect(data.kpis.totalRevenue).toBe(375);
  });

  it('keeps undefined ratio metrics unavailable while preserving valid zero revenue', () => {
    const parsed = parseInsightsCsv(
      'date,campaign,channel,spend,revenue,clicks,conversions,impressions\n' +
        '2026-04-01,Zero Spend,Search,0,500,0,0,0\n' +
        '2026-04-02,Zero Revenue,Email,100,0,10,5,100',
    );
    const zeroSpend = aggregateInsightsCsvRows([parsed.rows[0]]).kpis;
    const zeroRevenue = aggregateInsightsCsvRows([parsed.rows[1]]).kpis;

    expect(zeroSpend).toMatchObject({
      roi: null,
      ctr: null,
      cpc: null,
      costPerConversion: null,
    });
    expect(zeroRevenue).toMatchObject({
      roi: -100,
      cpc: 10,
      costPerConversion: 20,
    });
  });

  it('reports CSV rows whose dates cannot be filtered', () => {
    const parsed = parseInsightsCsv(
      'date,campaign,channel,spend,revenue,clicks,conversions,impressions\n' +
        'not-a-date,Spring,Meta,100,200,10,2,1000',
    );

    expect(parsed.rows).toHaveLength(0);
    expect(parsed.error).toContain('1 row');
    expect(parsed.error).toContain('Date column');
  });

  it('rejects blank, non-numeric, and negative metric values with row details', () => {
    const parsed = parseInsightsCsv(
      'date,campaign,channel,spend,revenue,clicks,conversions,impressions\n' +
        '2026-04-01,Spring,Meta,not-a-number,200,10,2,1000\n' +
        '2026-04-02,Spring,Meta,100,,10,2,1000\n' +
        '2026-04-03,Spring,Meta,100,200,-1,2,1000',
    );

    expect(parsed.invalidNumericRows).toBe(3);
    expect(parsed.error).toContain('spend at row 2');
    expect(parsed.error).toContain('revenue at row 3');
    expect(parsed.error).toContain('clicks at row 4');
  });
});

describe('File validation', () => {
  it('creates a downloadable sample with every required marketing column', () => {
    const sampleCsv = createSampleMarketingCsv();
    const headers = sampleCsv.split(/\r?\n/, 1)[0].split(',');
    const parsed = parseInsightsCsv(sampleCsv);

    expect(headers).toEqual(REQUIRED_MARKETING_COLUMNS);
    expect(validateMarketingCsvText(sampleCsv).isValid).toBe(true);
    expect(parsed.error).toBeNull();
    expect(parsed.rows).toHaveLength(3);
  });

  it('fails for missing marketing columns and passes for valid columns', () => {
    const invalid = validateMarketingCsvColumns(['name', 'email', 'salary']);
    expect(invalid.isValid).toBe(false);
    expect(invalid.missing).toContain('date');
    expect(invalid.missing).toContain('campaign');

    const valid = validateMarketingCsvText(
      'date,campaign,channel,spend,revenue,clicks,conversions,impressions\n2026-04-01,Spring,Meta,100,200,10,2,1000',
    );
    expect(valid.isValid).toBe(true);
    expect(valid.missing).toEqual([]);
  });
});

describe('Status mapping', () => {
  it('maps Applied, Dismissed, and Pending correctly', () => {
    expect(getRecommendationStatusLabel(true, 'pending')).toBe('Applied');
    expect(normalizeRecommendationStatus('applied')).toBe('Applied');
    expect(normalizeRecommendationStatus('dismissed')).toBe('Dismissed');
    expect(normalizeRecommendationStatus('pending')).toBe('Pending');
    expect(normalizeRecommendationStatus('unknown')).toBe('Pending');
  });
});

describe('Recommendation analysis scoping', () => {
  it('only restores applied IDs belonging to the current analysis', () => {
    const analysisScope = getAnalysisScope({ client_analysis_id: 'analysis-a' });
    const appliedIds = [
      scopeRecommendationId(analysisScope, 'rec-1'),
      scopeRecommendationId('analysis-b', 'rec-1'),
      'rec-1',
    ];

    expect(getRecommendationIdsForScope(appliedIds, analysisScope)).toEqual(['rec-1']);
  });
});
