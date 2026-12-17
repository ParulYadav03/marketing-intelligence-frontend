import Papa from 'papaparse';
import { REQUIRED_MARKETING_COLUMNS } from './validation';

const NUMERIC_COLUMNS = ['spend', 'revenue', 'clicks', 'conversions', 'impressions'];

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
  const text = String(value ?? '').trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function parseInsightsCsv(csvText) {
  if (!String(csvText ?? '').trim()) {
    return { headers: [], rows: [], error: 'The CSV file is empty.', invalidDateRows: 0, invalidNumericRows: 0 };
  }

  const parsed = Papa.parse(csvText, { header: true, skipEmptyLines: 'greedy' });
  const headers = parsed.meta.fields ?? [];
  const fieldByName = new Map(headers.map((field) => [normalizeHeader(field), field]));
  const getField = (row, name) => row[fieldByName.get(name)] ?? '';
  const missingColumns = REQUIRED_MARKETING_COLUMNS.filter(
    (column) => !fieldByName.has(normalizeHeader(column)),
  );
  if (missingColumns.length > 0) {
    return {
      headers,
      rows: [],
      error: `Missing required columns: ${missingColumns.join(', ')}.`,
      invalidDateRows: 0,
      invalidNumericRows: 0,
    };
  }

  let invalidDateRows = 0;
  const invalidNumericCells = [];
  const rows = parsed.data.flatMap((row, rowIndex) => {
    const date = normalizeDateValue(getField(row, 'date'));
    const metrics = Object.fromEntries(
      NUMERIC_COLUMNS.map((column) => [column, numericValue(getField(row, column))]),
    );
    NUMERIC_COLUMNS.forEach((column) => {
      if (metrics[column] === null) {
        invalidNumericCells.push({ column, row: rowIndex + 2 });
      }
    });

    if (!date) {
      if (Object.values(row).some((value) => String(value ?? '').trim())) invalidDateRows += 1;
      return [];
    }

    return [
      {
        date,
        campaign: String(getField(row, 'campaign') || 'Unknown').trim(),
        channel: String(getField(row, 'channel') || 'Unknown').trim(),
        ...metrics,
        raw: row,
      },
    ];
  });

  const errors = [];
  if (parsed.errors.length) {
    errors.push('Some rows in the uploaded CSV could not be read. Please check the file and upload it again.');
  }
  if (invalidDateRows > 0) {
    errors.push(
      `${invalidDateRows} row${invalidDateRows === 1 ? '' : 's'} in your CSV have a missing or invalid date. Please check the Date column.`,
    );
  }
  if (invalidNumericCells.length > 0) {
    const details = invalidNumericCells
      .slice(0, 5)
      .map(({ column, row }) => `${column} at row ${row}`)
      .join('; ');
    const remaining = invalidNumericCells.length - 5;
    errors.push(
      `Invalid numeric data: ${details}${remaining > 0 ? `; and ${remaining} more` : ''}. ` +
        'Use finite, non-negative numbers; blank or non-numeric values are not allowed.',
    );
  }
  if (parsed.data.length === 0 && errors.length === 0) {
    errors.push('The CSV file must contain at least one data row.');
  }

  return {
    headers,
    rows,
    error: errors.length > 0 ? errors.join(' ') : null,
    invalidDateRows,
    invalidNumericRows: new Set(invalidNumericCells.map(({ row }) => row)).size,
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
  const byCampaign = new Map();

  rows.forEach((row) => {
    if (!byDate.has(row.date)) byDate.set(row.date, []);
    byDate.get(row.date).push(row);

    if (!byChannel.has(row.channel)) byChannel.set(row.channel, []);
    byChannel.get(row.channel).push(row);

    const campaign = row.campaign || 'Unknown';
    if (!byCampaign.has(campaign)) byCampaign.set(campaign, []);
    byCampaign.get(campaign).push(row);
  });

  const weeklyTrend = [...byDate.entries()]
    .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
    .map(([date, dateRows]) => ({ date, ...summarizeRows(dateRows) }));
  const channelData = [...byChannel.entries()].map(([channel, channelRows]) => ({
    channel,
    ...summarizeRows(channelRows),
  }));
  const campaignData = [...byCampaign.entries()].map(([campaign, campaignRows]) => ({
    campaign,
    ...summarizeRows(campaignRows),
  }));
  const totals = summarizeRows(rows);
  const bestChannel = [...channelData]
    .filter((channel) => Number.isFinite(channel.revenue))
    .sort((a, b) => b.revenue - a.revenue)[0]?.channel ?? null;

  return {
    weeklyTrend,
    channelData,
    campaignData,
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
      cpc:
        totals.spend !== null && totals.clicks !== null && totals.clicks !== 0
          ? totals.spend / totals.clicks
          : null,
      costPerConversion:
        totals.spend !== null && totals.conversions !== null && totals.conversions !== 0
          ? totals.spend / totals.conversions
          : null,
    },
  };
}
