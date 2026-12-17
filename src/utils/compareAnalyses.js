import { getAnalysisSummary } from './analysisFingerprint';

export const COMPARISON_METRICS = [
  { key: 'spend', label: 'Spend', direction: 'min', kind: 'currency' },
  { key: 'revenue', label: 'Revenue', direction: 'max', kind: 'currency' },
  { key: 'roi', label: 'ROI', direction: 'max', kind: 'percent' },
  { key: 'roas', label: 'ROAS', direction: 'max', kind: 'ratio' },
  { key: 'cpa', label: 'CPA', direction: 'min', kind: 'currency' },
  { key: 'cpc', label: 'CPC', direction: 'min', kind: 'currency' },
  { key: 'conversionRate', label: 'Conversion Rate', direction: 'max', kind: 'percent' },
  { key: 'conversions', label: 'Conversions', direction: 'max', kind: 'count' },
  { key: 'clicks', label: 'Clicks', direction: 'max', kind: 'count' },
  { key: 'impressions', label: 'Impressions', direction: 'max', kind: 'count' },
];

export const MAX_COMPARISON_ANALYSES = 3;
export const DUPLICATE_SELECTION_MESSAGE =
  'These are the same analyses, comparison will show no difference';
export const MAX_SELECTION_MESSAGE =
  'You can compare up to 3 analyses at a time';

function toNumberOrNull(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function firstNumber(...values) {
  for (const value of values) {
    const number = toNumberOrNull(value);
    if (number !== null) return number;
  }
  return null;
}

function marketCurrency(market) {
  const key = String(market || '').toLowerCase().replace(/[^a-z]/g, '');
  if (key.includes('china')) return 'CNY';
  if (key.includes('unitedkingdom') || key.includes('london') || key === 'uk') return 'GBP';
  if (key.includes('chile')) return 'CLP';
  if (key.includes('unitedstates') || key === 'us' || key === 'usa') return 'USD';
  return 'USD';
}

function getCurrency(entry) {
  const explicit =
    entry?.currency ||
    entry?.analysis?.currency ||
    entry?.analysis?.currency_code ||
    entry?.analysis?.insights?.currency;
  if (explicit) return String(explicit).toUpperCase();
  return marketCurrency(entry?.market || entry?.analysis?.market || 'Unknown');
}

function computeKpis(entry) {
  const raw = entry?.normalized?.kpis ||
    entry?.kpis ||
    entry?.analysis?.kpis ||
    entry?.analysis?.insights?.kpis ||
    {};

  const spend = firstNumber(raw.totalSpend, raw.total_spend, raw.spend);
  const revenue = firstNumber(raw.totalRevenue, raw.total_revenue, raw.revenue);
  const conversions = firstNumber(raw.conversions, raw.totalConversions, raw.total_conversions);
  const clicks = firstNumber(raw.clicks, raw.totalClicks, raw.total_clicks);
  const impressions = firstNumber(raw.impressions, raw.totalImpressions, raw.total_impressions);

  return {
    spend,
    revenue,
    roi: spend !== null && revenue !== null && spend !== 0
      ? ((revenue - spend) / spend) * 100
      : null,
    roas: spend !== null && revenue !== null && spend !== 0
      ? revenue / spend
      : null,
    cpa: spend !== null && spend !== 0 && conversions !== null && conversions !== 0
      ? spend / conversions
      : null,
    cpc: spend !== null && spend !== 0 && clicks !== null && clicks !== 0
      ? spend / clicks
      : null,
    conversionRate: conversions !== null && clicks !== null && clicks !== 0
      ? (conversions / clicks) * 100
      : null,
    conversions,
    clicks,
    impressions,
  };
}

function extractBreakdown(entry, type) {
  const analysis = entry?.analysis || {};
  const normalized = entry?.normalized || {};
  const candidates = type === 'campaign'
    ? [
        normalized.campaignData,
        analysis.campaign_breakdown,
        analysis.campaignBreakdown,
        analysis.campaignData,
        analysis.campaign_data,
        analysis.top_campaigns,
        analysis.insights?.campaign_breakdown,
        entry?.campaignData,
      ]
    : [
        normalized.channelData,
        analysis.channel_breakdown,
        analysis.channelBreakdown,
        analysis.channelData,
        analysis.channel_data,
        analysis.channels,
        analysis.insights?.channel_breakdown,
        entry?.channelData,
      ];

  let source = [];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length) {
      source = candidate;
      break;
    }
  }

  return source
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const rawName = type === 'campaign'
        ? item.campaign ?? item.campaign_name ?? item.campaignName ?? item.name
        : item.channel ?? item.name;
      const name = rawName ? String(rawName).trim() : '';
      if (!name) return null;

      const spend = firstNumber(item.spend, item.total_spend, item.totalSpend);
      const revenue = firstNumber(item.revenue, item.total_revenue, item.totalRevenue);
      const providedRoi = toNumberOrNull(item.roi ?? item.ROI);
      const computedRoi = spend !== null && revenue !== null && spend !== 0
        ? ((revenue - spend) / spend) * 100
        : null;
      const roi = computedRoi !== null
        ? computedRoi
        : spend === 0
          ? null
          : providedRoi;

      return { name, spend, revenue, roi };
    })
    .filter((item) => item && item.roi !== null);
}

function pickBestWorst(items) {
  if (!items.length) return { best: null, worst: null };
  const sorted = [...items].sort((a, b) => (
    b.roi - a.roi || a.name.localeCompare(b.name)
  ));
  return {
    best: { ...sorted[0] },
    worst: { ...sorted[sorted.length - 1] },
  };
}

function getDateRangeAndRows(entry) {
  const analysis = entry?.analysis || {};
  const summary = getAnalysisSummary({
    ...analysis,
    kpis: analysis.kpis || analysis.insights?.kpis || entry?.normalized?.kpis || entry?.kpis || {},
    weeklyTrend:
      analysis.weeklyTrend ||
      analysis.insights?.weeklyTrend ||
      entry?.normalized?.weeklyTrend ||
      [],
    rows: entry?.rows || analysis.rows,
  });
  const rowsCount = toNumberOrNull(entry?.rowsCount ?? entry?.rowCount) ?? summary.rowCount ?? 0;
  return {
    dateRange: entry?.dateRange || summary.dateRange || '',
    rowsCount,
  };
}

function findMetricWinner(entries, metric) {
  const values = entries
    .map((entry) => ({ id: entry.id, value: entry.kpis[metric.key] }))
    .filter(({ value }) => value !== null)
    .filter(({ value }) => (metric.key === 'spend' && metric.direction === 'min' ? value > 0 : true));

  if (!values.length) return null;

  const target = metric.direction === 'min'
    ? Math.min(...values.map(({ value }) => value))
    : Math.max(...values.map(({ value }) => value));
  const winners = values.filter(({ value }) => value === target);
  if (winners.length > 1) return 'tie';
  return winners[0].id;
}

function findRunnerUp(entries, metric, winnerId) {
  const values = entries
    .filter((entry) => entry.id !== winnerId)
    .map((entry) => ({ id: entry.id, value: entry.kpis[metric.key] }))
    .filter(({ value }) => value !== null)
    .filter(({ value }) => (metric.key === 'spend' && metric.direction === 'min' ? value > 0 : true));
  if (!values.length) return null;
  const target = metric.direction === 'min'
    ? Math.min(...values.map(({ value }) => value))
    : Math.max(...values.map(({ value }) => value));
  return values.find(({ value }) => value === target) || null;
}

function computeDelta(metric, winnerValue, runnerUpValue) {
  if (winnerValue === null || runnerUpValue === null) return null;
  if (metric.kind === 'percent') return winnerValue - runnerUpValue;
  if (runnerUpValue === 0) return null;
  const advantage = metric.direction === 'min'
    ? runnerUpValue - winnerValue
    : winnerValue - runnerUpValue;
  return (advantage / Math.abs(runnerUpValue)) * 100;
}

function formatCompactNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'N/A';
  const rounded = Math.round(Number(value) * 10) / 10;
  if (Object.is(rounded, -0) || rounded === 0) return '0';
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatDelta(delta) {
  if (delta === null || !Number.isFinite(delta)) return 'N/A';
  const sign = delta > 0 ? '+' : '';
  return `${sign}${formatCompactNumber(delta)}%`;
}

function shortMarketName(market) {
  const name = String(market || 'Unknown').trim();
  const key = name.toLowerCase();
  if (key === 'uk' || key.startsWith('united kingdom')) return 'UK';
  if (key === 'us' || key === 'usa' || key.startsWith('united states')) return 'US';
  return name;
}

function buildDeltas(entries, metricWinners) {
  return COMPARISON_METRICS.map((metric) => {
    const winner = metricWinners[metric.key];
    if (winner === 'tie') {
      return {
        metric: metric.key,
        label: metric.label,
        winner: 'tie',
        runnerUp: null,
        winnerValue: null,
        runnerUpValue: null,
        deltaValue: null,
        vsWinner: 'Tie',
      };
    }
    if (!winner) {
      return {
        metric: metric.key,
        label: metric.label,
        winner: null,
        runnerUp: null,
        winnerValue: null,
        runnerUpValue: null,
        deltaValue: null,
        vsWinner: 'N/A',
      };
    }
    const winnerEntry = entries.find((entry) => entry.id === winner);
    const winnerValue = winnerEntry ? winnerEntry.kpis[metric.key] : null;
    const runnerUp = winnerEntry ? findRunnerUp(entries, metric, winner) : null;
    const runnerUpValue = runnerUp ? runnerUp.value : null;
    const deltaValue = computeDelta(metric, winnerValue, runnerUpValue);
    return {
      metric: metric.key,
      label: metric.label,
      winner,
      runnerUp: runnerUp?.id ?? null,
      winnerValue,
      runnerUpValue,
      deltaValue,
      vsWinner: formatDelta(deltaValue),
    };
  });
}

function buildOverallReason(entries, status, overallWinner) {
  if (entries.length < 2) return 'Select at least 2 analyses to compare';
  if (status === 'cannot_determine') return 'Winner cannot be determined - ROI data missing';

  const roiValues = entries
    .map((entry) => ({ entry, value: entry.kpis.roi }))
    .filter(({ value }) => value !== null);
  const maxRoi = Math.max(...roiValues.map(({ value }) => value));
  const top = roiValues.filter(({ value }) => value === maxRoi);

  if (status === 'tie') {
    const names = top.map(({ entry }) => shortMarketName(entry.market));
    if (names.length === 2) return `Tie - Both have ${formatCompactNumber(maxRoi)}% ROI`;
    return `Tie - ${names.join(', ')} all have ${formatCompactNumber(maxRoi)}% ROI`;
  }

  const winner = entries.find((entry) => entry.id === overallWinner);
  const runnerEntry = entries
    .filter((entry) => entry.id !== overallWinner)
    .map((entry) => ({ entry, value: entry.kpis.roi }))
    .filter(({ value }) => value !== null)
    .sort((a, b) => b.value - a.value)[0];

  if (!runnerEntry) {
    return `${shortMarketName(winner.market)} is performing best - ${formatCompactNumber(maxRoi)}% ROI`;
  }
  const delta = maxRoi - runnerEntry.value;
  const sign = delta > 0 ? '+' : '';
  return `${shortMarketName(winner.market)} is performing best - ${formatCompactNumber(maxRoi)}% ROI vs ${shortMarketName(runnerEntry.entry.market)} ${formatCompactNumber(runnerEntry.value)}% (${sign}${formatCompactNumber(delta)}% better)`;
}

export function compareAnalyses(analyses = []) {
  const list = Array.isArray(analyses) ? analyses : [];
  const entries = list.map((entry, index) => {
    const market = entry?.market || entry?.analysis?.market || 'Unknown';
    const id = String(entry?.id ?? index);
    const { dateRange, rowsCount } = getDateRangeAndRows(entry);
    const kpis = computeKpis(entry);
    const campaigns = extractBreakdown(entry, 'campaign');
    const channels = extractBreakdown(entry, 'channel');
    const { best: bestCampaign, worst: worstCampaign } = pickBestWorst(campaigns);
    const { best: bestChannel, worst: worstChannel } = pickBestWorst(channels);
    return {
      id,
      market,
      currency: getCurrency(entry),
      dateRange,
      rowsCount,
      fileName: entry?.fileName || '',
      kpis,
      bestCampaign,
      worstCampaign,
      bestChannel,
      worstChannel,
    };
  });

  const metricWinners = {};
  COMPARISON_METRICS.forEach((metric) => {
    metricWinners[metric.key] = entries.length >= 2
      ? findMetricWinner(entries, metric)
      : null;
  });

  const overallWinner = entries.length >= 2 ? metricWinners.roi : null;
  const status = entries.length < 2
    ? 'cannot_determine'
    : overallWinner === 'tie'
      ? 'tie'
      : overallWinner === null
        ? 'cannot_determine'
        : 'ok';

  const warnings = [];
  const dateRanges = [...new Set(entries.map((entry) => entry.dateRange).filter(Boolean))];
  if (dateRanges.length > 1) {
    warnings.push('Date ranges differ, compare ratios instead of absolute Spend / Revenue');
  }
  const currencies = [...new Set(entries.map((entry) => entry.currency).filter(Boolean))];
  if (currencies.length > 1) {
    warnings.push('Currency differs - compare ratios, not absolute values');
  }

  return {
    entries,
    metricWinners,
    overallWinner,
    overallWinnerReason: buildOverallReason(entries, status, overallWinner),
    deltas: entries.length >= 2 ? buildDeltas(entries, metricWinners) : [],
    warnings,
    status,
  };
}
