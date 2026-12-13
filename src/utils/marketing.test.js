import { describe, expect, it } from 'vitest';
import { mapRecommendationsToExportRows, toCsvString } from './csvExport';
import { validateMarketingCsvColumns, validateMarketingCsvText } from './validation';
import { getRecommendationStatusLabel, normalizeRecommendationStatus } from './status';

describe('CSV export', () => {
  it('includes Status header and marks applied rows as Applied', () => {
    const recommendations = [
      { id: 'rec-1', title: 'Increase Meta Budget', channel: 'Meta', priority: 'High', impact: '+18%', effort: 'Low', reason: 'Strong ROI' },
      { id: 'rec-2', title: 'Pause LinkedIn', channel: 'LinkedIn', priority: 'Medium', impact: 'Save budget', effort: 'Low', reason: 'Low conversions' },
    ];

    const rows = mapRecommendationsToExportRows(recommendations, ['rec-1'], 'all', '2026-04-15');
    const csv = toCsvString(rows);

    expect(csv.split('\n')[0]).toContain('Status');
    expect(rows.find((r) => r.Title === 'Increase Meta Budget')?.Status).toBe('Applied');
    expect(rows.find((r) => r.Title === 'Pause LinkedIn')?.Status).toBe('Pending');
    expect(csv).toContain('Applied');
  });
});

describe('File validation', () => {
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
