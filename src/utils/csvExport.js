export const EXPORT_HEADERS = [
  'Title',
  'Channel',
  'Priority',
  'Impact',
  'Effort',
  'Why (evidence from data)',
  'Status',
  'Applied_Date',
];

export function mapRecommendationsToExportRows(
  recommendations = [],
  appliedIds = [],
  statusFilter = 'all',
  appliedDate = '',
) {
  const appliedSet = new Set((appliedIds || []).map((id) => String(id)));

  const rows = (recommendations || []).map((rec) => {
    const recId = String(rec.id ?? rec.recommendation_id ?? rec.title ?? '');
    const isApplied = appliedSet.has(recId);
    return {
      Title: rec.title || '',
      Channel: rec.channel || '',
      Priority: rec.priority || '',
      Impact: rec.impact || '',
      Effort: rec.effort || '',
      'Why (evidence from data)': rec.reason || rec.why || '',
      Status: isApplied ? 'Applied' : 'Pending',
      Applied_Date: isApplied ? appliedDate : '',
    };
  });

  if (statusFilter === 'applied') {
    return rows.filter((row) => row.Status === 'Applied');
  }
  return rows;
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
