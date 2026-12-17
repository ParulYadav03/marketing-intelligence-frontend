function normalizeValue(v) {
  if (v === null || v === undefined) return '';
  const s = String(v).trim();
  if (s === '') return '';
  const n = Number(s);
  return Number.isFinite(n) ? String(n) : s.toLowerCase();
}

function pick(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== '') return obj[k];
  }
  return '';
}

// Simple deterministic hash (djb2-ish) over string -> hex
export function hashString(input) {
  let h1 = 5381;
  let h2 = 52711;
  const str = String(input || '');
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = ((h1 << 5) + h1) ^ c;
    h2 = ((h2 << 5) + h2) ^ c;
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

function getRows(analysis) {
  const candidates = [
    analysis?.rows,
    analysis?.data,
    analysis?.insights?.rows,
    analysis?.raw_rows,
    analysis?.rawRows,
    analysis?.result?.rows,
  ];
  for (const c of candidates) if (Array.isArray(c) && c.length) return c;
  return [];
}

function getChannelData(analysis) {
  const candidates = [
    analysis?.channelData,
    analysis?.channel_breakdown,
    analysis?.channelBreakdown,
    analysis?.insights?.channelData,
    analysis?.insights?.channel_breakdown,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length) return candidate;
  }
  return [];
}

function getTrendData(analysis) {
  const candidates = [
    analysis?.weeklyTrend,
    analysis?.weekly_trend,
    analysis?.daily_trend,
    analysis?.insights?.weeklyTrend,
    analysis?.insights?.weekly_trend,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length) return candidate;
  }
  return [];
}

function getAnalysisKpis(analysis) {
  return analysis?.kpis || analysis?.insights?.kpis || analysis?.normalized?.kpis || {};
}

function firstValue(object, keys) {
  for (const key of keys) {
    if (object?.[key] !== null && object?.[key] !== undefined && object[key] !== '') {
      return object[key];
    }
  }
  return null;
}

function rowSignature(row) {
  const channel = normalizeValue(pick(row, ['channel', 'Channel']));
  const campaign = normalizeValue(pick(row, ['campaign', 'Campaign', 'campaign_name', 'campaignName']));
  const date = normalizeValue(pick(row, ['date', 'Date', 'day', 'Day']));
  const spend = normalizeValue(pick(row, ['spend', 'Spend', 'cost', 'Cost']));
  const revenue = normalizeValue(pick(row, ['revenue', 'Revenue', 'sales', 'Sales']));
  const conversions = normalizeValue(pick(row, ['conversions', 'Conversions', 'orders', 'Orders']));
  const impressions = normalizeValue(pick(row, ['impressions', 'Impressions']));
  return [channel, campaign, date, spend, revenue, conversions, impressions].join('|');
}

export function getAnalysisContentHash(analysis) {
  if (!analysis || typeof analysis !== 'object') return '';
  if (analysis.contentHash) return String(analysis.contentHash);
  if (analysis.content_hash) return String(analysis.content_hash);
  const rows = getRows(analysis);
  if (rows.length > 0) {
    const sigs = rows.map(rowSignature).sort();
    return hashString(`rows:${sigs.join('\n')}`);
  }
  // Fallback: use available normalized data
  const channelData = getChannelData(analysis);
  const trend = getTrendData(analysis);
  const kpis = getAnalysisKpis(analysis);
  const fallback = JSON.stringify({
    market: analysis?.market || '',
    channels: channelData.map((channel) => [
      normalizeValue(pick(channel, ['channel', 'Channel'])),
      normalizeValue(pick(channel, ['campaign', 'Campaign', 'campaign_name', 'campaignName'])),
      normalizeValue(pick(channel, ['spend', 'Spend', 'total_spend', 'totalSpend', 'cost', 'Cost'])),
      normalizeValue(pick(channel, ['revenue', 'Revenue', 'total_revenue', 'totalRevenue', 'sales', 'Sales'])),
      normalizeValue(pick(channel, ['roi', 'ROI'])),
      normalizeValue(pick(channel, ['conversions', 'Conversions', 'total_conversions', 'totalConversions', 'orders', 'Orders'])),
      normalizeValue(pick(channel, ['clicks', 'Clicks', 'total_clicks', 'totalClicks'])),
      normalizeValue(pick(channel, ['impressions', 'Impressions', 'total_impressions', 'totalImpressions'])),
    ]).sort(),
    trend: trend.map((item) => [
      normalizeValue(pick(item, ['date', 'Date', 'week', 'Week', 'label'])),
      normalizeValue(pick(item, ['spend', 'Spend', 'total_spend', 'totalSpend'])),
      normalizeValue(pick(item, ['revenue', 'Revenue', 'total_revenue', 'totalRevenue'])),
      normalizeValue(pick(item, ['clicks', 'Clicks', 'total_clicks', 'totalClicks'])),
      normalizeValue(pick(item, ['conversions', 'Conversions', 'total_conversions', 'totalConversions'])),
      normalizeValue(pick(item, ['impressions', 'Impressions', 'total_impressions', 'totalImpressions'])),
    ]).sort(),
    kpis: [
      normalizeValue(firstValue(kpis, ['totalSpend', 'total_spend', 'spend'])),
      normalizeValue(firstValue(kpis, ['totalRevenue', 'total_revenue', 'revenue'])),
      normalizeValue(firstValue(kpis, ['roi', 'ROI'])),
      normalizeValue(firstValue(kpis, ['ctr', 'CTR'])),
      normalizeValue(firstValue(kpis, ['conversions', 'totalConversions', 'total_conversions'])),
      normalizeValue(firstValue(kpis, ['clicks', 'totalClicks', 'total_clicks'])),
      normalizeValue(firstValue(kpis, ['impressions', 'totalImpressions', 'total_impressions'])),
    ],
  });
  return hashString(`fallback:${fallback}`);
}

export function getAnalysisDatasetFingerprint(entry) {
  if (!entry || typeof entry !== 'object') return '';
  const analysis = entry.analysis || entry.raw_response || entry;
  const explicitHash = entry.fileHash || entry.file_hash ||
    analysis?.fileHash || analysis?.file_hash || entry.contentHash || entry.content_hash ||
    analysis?.contentHash || analysis?.content_hash;
  const rows = getRows(analysis);
  const channels = getChannelData(analysis);
  const trend = getTrendData(analysis);
  const kpis = getAnalysisKpis(analysis);
  const hasKpiEvidence = Object.values(kpis).some((value) => (
    value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
  ));
  if (!explicitHash && rows.length === 0 && channels.length === 0 && trend.length === 0 && !hasKpiEvidence) {
    return '';
  }

  const market = normalizeValue(entry.market || analysis?.market || 'unknown');
  const rawFileName = entry.fileName || entry.file_name ||
    analysis?.fileName || analysis?.file_name || analysis?.filename || '';
  const fileName = String(rawFileName).replace(/\\/g, '/').split('/').pop().trim().toLowerCase();
  const contentHash = explicitHash || getAnalysisContentHash(analysis);
  return hashString(`dataset:${market}|${fileName}|${contentHash}`);
}

function parseDateAny(value) {
  if (!value) return null;
  const s = String(value).trim();
  if (!s) return null;
  // ISO or yyyy-mm-dd
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d;
  // dd/mm/yyyy or mm/dd/yyyy
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    const a = Number(m[1]); const b = Number(m[2]); const y = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
    // assume day-first if > 12
    const day = a > 12 ? a : b > 12 ? b : a;
    const month = a > 12 ? b : b > 12 ? a : b;
    const dt = new Date(y, month - 1, day);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

function fmtDateShort(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
function fmtDateRange(start, end) {
  if (!start && !end) return '';
  if (start && end) {
    const sameYear = start.getFullYear() === end.getFullYear();
    const left = start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const right = end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return sameYear ? `${left} - ${right}` : `${left} ${start.getFullYear()} - ${right}`;
  }
  const one = start || end;
  return one.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function getAnalysisSummary(analysis) {
  const rows = getRows(analysis);
  const channelData = Array.isArray(analysis?.channelData) ? analysis.channelData : (Array.isArray(analysis?.insights?.channelData) ? analysis.insights.channelData : []);
  const trend = Array.isArray(analysis?.weeklyTrend) ? analysis.weeklyTrend : (Array.isArray(analysis?.insights?.weeklyTrend) ? analysis.insights.weeklyTrend : []);
  const kpis = analysis?.kpis || analysis?.insights?.kpis || {};

  const rowCount = rows.length || (Array.isArray(analysis?.channelData) ? null : null);
  const channelSet = new Set();
  rows.forEach((r) => { const c = pick(r, ['channel','Channel']); if (c) channelSet.add(String(c).trim().toLowerCase()); });
  channelData.forEach((c) => { if (c?.channel) channelSet.add(String(c.channel).trim().toLowerCase()); });
  const channelCount = channelSet.size || channelData.length || 0;

  const dates = [];
  rows.forEach((r) => { const d = parseDateAny(pick(r, ['date','Date','day','Day'])); if (d) dates.push(d); });
  trend.forEach((t) => { const d = parseDateAny(t?.date || t?.week || t?.label); if (d) dates.push(d); });
  dates.sort((a,b)=>a-b);
  const dateRange = dates.length ? fmtDateRange(dates[0], dates[dates.length-1]) : '';

  const spend = Number(kpis.totalSpend ?? kpis.spend);
  return {
    rowCount: rowCount || (trend.length ? trend.length : 0),
    channelCount,
    dateRange,
    spend: Number.isFinite(spend) ? spend : null,
  };
}

export function formatContentSummary(summary) {
  if (!summary) return '';
  const parts = [];
  if (summary.rowCount) parts.push(`${summary.rowCount.toLocaleString()} rows`);
  if (summary.channelCount) parts.push(`${summary.channelCount} channels`);
  if (summary.dateRange) parts.push(summary.dateRange);
  if (Number.isFinite(summary.spend)) parts.push(`Spend $${Number(summary.spend).toLocaleString(undefined,{maximumFractionDigits:0})}`);
  return parts.join(' · ');
}

export function getDuplicateInfo(items = []) {
  // items: [{id, contentHash, fileName, ...}]
  const byHash = new Map();
  items.forEach((item) => {
    const hash = item?.contentHash;
    if (!hash) return;
    if (!byHash.has(hash)) byHash.set(hash, []);
    byHash.get(hash).push(item);
  });
  return byHash;
}

export function getOverlapRatio(a, b) {
  const rowsA = getRows(a);
  const rowsB = getRows(b);
  if (!rowsA.length || !rowsB.length) return 0;
  const setA = new Set(rowsA.map(rowSignature));
  const setB = new Set(rowsB.map(rowSignature));
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const sig of setA) if (setB.has(sig)) inter++;
  // ratio relative to smaller file
  return inter / Math.min(setA.size, setB.size);
}
