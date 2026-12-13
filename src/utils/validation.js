export const REQUIRED_MARKETING_COLUMNS = [
  'date',
  'campaign',
  'channel',
  'spend',
  'revenue',
  'clicks',
  'conversions',
  'impressions',
];

export function validateMarketingCsvColumns(columns = []) {
  const normalized = (columns || []).map((c) => String(c || '').trim().toLowerCase());
  const missing = REQUIRED_MARKETING_COLUMNS.filter((col) => !normalized.includes(col));
  return {
    isValid: missing.length === 0,
    missing,
  };
}

export function validateMarketingCsvText(csvText = '') {
  const firstLine = String(csvText || '')
    .split(/\r?\n/)
    .find((line) => line.trim().length > 0) || '';
  const headers = firstLine.split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  return validateMarketingCsvColumns(headers);
}
