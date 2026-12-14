import Papa from 'papaparse';

function normalizeHeader(header) {
  return String(header ?? '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function normalizeDateValue(value) {
  const text = String(value ?? '').trim();
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  const usMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text);
  const match = isoMatch || usMatch;
  if (!match) return null;

  const yearValue = isoMatch ? match[1] : match[3];
  const shortYear = !isoMatch && yearValue.length === 2;
  const yearNumber = Number(yearValue);
  const year = shortYear
    ? yearNumber >= 50
      ? 1900 + yearNumber
      : 2000 + yearNumber
    : yearNumber;
  const month = Number(isoMatch ? match[2] : match[1]);
  const day = Number(isoMatch ? match[3] : match[2]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

function numericValue(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const parsed = Number(String(value).replace(/[$,\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseInsightsCsv(csvText) {
  if (!String(csvText ?? '').trim()) {
    return { headers: [], rows: [], error: null, invalidDateRows: 0 };
  }

  const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: 'greedy' });
  const headers = parsed.meta.fields ?? [];
  const fieldByName = new Map(headers.map((field) => [normalizeHeader(field), field]));
  const getField = (row, name) => row[fieldByName.get(name)] ?? '';
  if (!fieldByName.has('date')) {
    return {
      headers,
      rows: [],
      error: 'The uploaded CSV does not have a readable Date column.',
      invalidDateRows: 0,
    };
  }

  let invalidDateRows = 0;
  const rows = parsed.data.flatMap((row) => {
    const date = normalizeDateValue(getField(row, 'date'));
    if (!date) {
      if (Object.values(row).some((value) => String(value ?? '').trim())) invalidDateRows += 1;
      return [];
    }

    return [
      {
        date,
        channel: String(getField(row, 'channel') || 'Unknown').trim(),
        spend: numericValue(getField(row, 'spend')),
        revenue: numericValue(getField(row, 'revenue')),
        clicks: numericValue(getField(row, 'clicks')),
        impressions: numericValue(getField(row, 'impressions')),
        conversions: numericValue(getField(row, 'conversions')),
        raw: row,
      },
    ];
  });

  return {
    headers,
    rows,
    error: parsed.errors.length
      ? 'Some rows in the uploaded CSV could not be read. Please check the file and upload it again.'
      : invalidDateRows > 0
        ? `${invalidDateRows} row${invalidDateRows === 1 ? '' : 's'} in the uploaded CSV have a missing or invalid date. Please check the Date column.`
        : null,
    invalidDateRows,
  };
}

function sumMetric(rows, metric) {
  const values = rows.map((row) => row[metric]).filter(Number.isFinite);
  return values.length ? values.reduce((total, value) => total + value, 0) : null;
}

function summarizeRows(rows) {
  const spend = sumMetric(rows, 'spend');
  const revenue = sumMetric(rows, 'revenue');
  const clicks = sumMetric(rows, 'clicks');
  const impressions = sumMetric(rows, 'impressions');
  return {
    spend,
    revenue,
    clicks,
    impressions,
    conversions: sumMetric(rows, 'conversions'),
    roi: spend !== null && revenue !== null && spend !== 0 ? ((revenue - spend) / spend) * 100 : null,
  };
}

export function aggregateInsightsCsvRows(rows) {
  const byDate = new Map();
  const byChannel = new Map();

  rows.forEach((row) => {
    if (!byDate.has(row.date)) byDate.set(row.date, []);
    byDate.get(row.date).push(row);

    if (!byChannel.has(row.channel)) byChannel.set(row.channel, []);
    byChannel.get(row.channel).push(row);
  });

  const weeklyTrend = [...byDate.entries()]
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, dateRows]) => ({ date, ...summarizeRows(dateRows) }));
  const channelData = [...byChannel.entries()].map(([channel, channelRows]) => ({
    channel,
    ...summarizeRows(channelRows),
  }));
  const totals = summarizeRows(rows);
  const bestChannel = [...channelData]
    .filter((channel) => Number.isFinite(channel.revenue))
    .sort((a, b) => b.revenue - a.revenue)[0]?.channel ?? null;

  return {
    weeklyTrend,
    channelData,
    bestChannel,
    kpis: {
      totalSpend: totals.spend,
      totalRevenue: totals.revenue,
      roi: totals.roi,
      ctr:
        totals.clicks !== null && totals.impressions !== null && totals.impressions !== 0
          ? (totals.clicks / totals.impressions) * 100
          : null,
      clicks: totals.clicks,
      impressions: totals.impressions,
      conversions: totals.conversions,
    },
  };
}
