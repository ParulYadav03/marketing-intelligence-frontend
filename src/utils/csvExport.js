export const RECOMMENDATION_EXPORT_HEADERS = [
  'title',
  'channel',
  'priority',
  'status',
  'spend',
  'revenue',
  'roas',
  'action',
];

export const EXPORT_HEADERS = RECOMMENDATION_EXPORT_HEADERS;

function getNumericValue(...values) {
  const value = values.find((candidate) => candidate !== null && candidate !== undefined && candidate !== '');
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function mapRecommendationsToExportRows(
  recommendations = [],
  statuses = {},
  channelData = [],
) {
  return recommendations.map((rec) => {
    const recId = String(rec.id ?? rec.recommendation_id ?? rec.title ?? '');
    const channel = String(rec.channel || '');
    const channelMetrics = channelData.find(
      (item) => item.channel?.toLowerCase() === channel.toLowerCase(),
    );
    const spend = getNumericValue(
      rec.current_spend,
      rec.currentSpend,
      rec.spend,
      channelMetrics?.spend,
    );
    const revenue = getNumericValue(
      rec.current_revenue,
      rec.currentRevenue,
      rec.revenue,
      channelMetrics?.revenue,
    );
    const explicitRoas = getNumericValue(rec.roas, rec.ROAS);
    const status = statuses[recId];

    return {
      title: rec.title || '',
      channel,
      priority: rec.priority || '',
      status: status === 'applied' ? 'Applied' : status === 'rejected' ? 'Rejected' : 'Pending',
      spend: spend ?? '',
      revenue: revenue ?? '',
      roas: explicitRoas ?? (spend > 0 && revenue !== null ? revenue / spend : ''),
      action: rec.action || rec.description || rec.reason || rec.why || '',
    };
  });
}

function escapeCsv(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function toCsvString(rows = [], headers = EXPORT_HEADERS) {
  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((row) => headers.map((header) => escapeCsv(row[header])).join(',')),
  ];
  return lines.join('\n');
}
