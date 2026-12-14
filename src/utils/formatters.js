export function formatNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '-';
  }
  return new Intl.NumberFormat().format(Number(value));
}

export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '-';
  }
  return `${Number(value).toFixed(2)}%`;
}

export function formatCurrency(value, currency = 'USD') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '-';
  }
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function parseIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''));
  if (!match) return null;

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (
    date.getUTCFullYear() !== Number(match[1]) ||
    date.getUTCMonth() !== Number(match[2]) - 1 ||
    date.getUTCDate() !== Number(match[3])
  ) {
    return null;
  }
  return date;
}

export function formatExportDate(value) {
  const date = parseIsoDate(value);
  if (!date) return String(value ?? '');

  const year = String(date.getUTCFullYear()).slice(-2);
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${month}/${day}/${year}`;
}

export function formatCsvDateAsText(value) {
  const formattedDate = formatExportDate(value);
  return formattedDate ? `'${formattedDate}` : formattedDate;
}

export function formatChartDate(value) {
  const date = parseIsoDate(value);
  if (!date) return String(value ?? '');
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function getDateRange(values) {
  const dates = [...new Set(values.map((value) => parseIsoDate(value)?.toISOString().slice(0, 10)).filter(Boolean))].sort();
  if (dates.length === 0) return null;

  const first = parseIsoDate(dates[0]);
  const last = parseIsoDate(dates[dates.length - 1]);
  const formatDate = (date, includeYear) =>
    new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      ...(includeYear ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    }).format(date);
  const sameYear = first.getUTCFullYear() === last.getUTCFullYear();

  return {
    days: dates.length,
    label: sameYear
      ? `${formatDate(first, false)} – ${formatDate(last, true)}`
      : `${formatDate(first, true)} – ${formatDate(last, true)}`,
  };
}
