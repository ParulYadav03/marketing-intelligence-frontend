import { REQUIRED_MARKETING_COLUMNS } from './validation';

const sampleRows = [
  {
    date: '2026-04-01',
    campaign: 'Spring Sale',
    channel: 'Meta Ads',
    spend: 1200,
    revenue: 5400,
    clicks: 3400,
    conversions: 120,
    impressions: 42000,
  },
  {
    date: '2026-04-02',
    campaign: 'Spring Sale',
    channel: 'Google Ads',
    spend: 950,
    revenue: 4300,
    clicks: 2800,
    conversions: 95,
    impressions: 36000,
  },
  {
    date: '2026-04-03',
    campaign: 'Brand Search',
    channel: 'Google Ads',
    spend: 600,
    revenue: 3200,
    clicks: 1900,
    conversions: 70,
    impressions: 24000,
  },
];

export function createSampleMarketingCsv() {
  const rows = sampleRows.map((row) =>
    REQUIRED_MARKETING_COLUMNS.map((column) => row[column]).join(','),
  );
  return [REQUIRED_MARKETING_COLUMNS.join(','), ...rows].join('\n');
}
