import { ArrowLeft, ArrowRight, CalendarDays, Download, Plus, Send, Sparkles, Trash2, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChartsSection from '../components/ChartsSection';
import KpiCards from '../components/KpiCards';
import MarketComparison from '../components/MarketComparison';
import RecommendationsSection from '../components/RecommendationsSection';
import { MARKET_INFO, MarketFlag } from '../components/Sidebar';
import StepIndicator from '../components/StepIndicator';
import UploadSection from '../components/UploadSection';
import { toCsvString } from '../utils/csvExport';
import { formatCsvDateAsText, getDateRange } from '../utils/formatters';
import {
  aggregateInsightsCsvRows,
  normalizeDateValue,
  parseInsightsCsv,
} from '../utils/insightsData';
import {
  formatContentSummary,
  getAnalysisContentHash,
  getAnalysisDatasetFingerprint,
  getAnalysisSummary,
  getOverlapRatio,
} from '../utils/analysisFingerprint';
import { deduplicateRecommendations } from '../utils/recommendationFingerprint';
import { createSampleMarketingCsv } from '../utils/sampleMarketingCsv';
import {
  createAnalysisScopeId,
  getAnalysisScope,
} from '../utils/recommendationScope';
import { clearApiFingerprintCache } from '../utils/apiCache';
import {
  compareAnalyses,
  DUPLICATE_SELECTION_MESSAGE,
  MAX_COMPARISON_ANALYSES,
  MAX_SELECTION_MESSAGE,
} from '../utils/compareAnalyses';
import {
  analyzeFile,
  askQuestion,
  checkAiHealth,
  deleteAnalysis,
  generateMarketIcpProfile,
  getAnalysisHistory,
  getRecommendationStatuses,
  getRecommendations,
  getSampleInsights,
  saveRecommendationStatus,
} from '../services/api';
import {
  getLatestAnalysisFromDb,
  saveAnalysisToDb,
} from '../services/supabaseDb';
import { isSupabaseConfigured } from '../services/supabase';

const USER_ID = 'demo-user';
const LAST_ANALYSIS_KEY = `lastAnalysis:${USER_ID}`;
const ANALYSIS_HISTORY_KEY = `analysisHistory:${USER_ID}`;
const ACTIVE_DATASET_REMOVED_KEY = `activeDatasetRemoved:${USER_ID}`;
const NOOP = () => {};
const ASK_MARKDOWN_COMPONENTS = {
  h1: ({ children }) => <h1 className="mb-2 text-sm font-bold leading-snug">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-1.5 text-xs font-bold leading-snug">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-1 text-[11px] font-bold leading-snug">{children}</h3>,
  p: ({ children }) => <p className="mb-1.5 last:mb-0 whitespace-pre-wrap">{children}</p>,
  ul: ({ children }) => <ul className="my-1.5 list-disc space-y-0.5 pl-4">{children}</ul>,
  ol: ({ children }) => <ol className="my-1.5 list-decimal space-y-0.5 pl-4">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  blockquote: ({ children }) => (
    <blockquote className="my-2 border-l-2 border-[#D8D4CB] pl-2 text-[#555A54]">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded bg-[#F3F1EC] px-1 py-0.5 font-mono text-[0.95em]">
      {children}
    </code>
  ),
};
const MARKETS = [
  { value: 'China', label: 'China', info: 'Luxury gifting, Xiaohongshu' },
  { value: 'United Kingdom (London)', label: 'United Kingdom (London)', info: 'Harrods, heritage' },
  { value: 'Chile', label: 'Chile', info: 'Santiago events' },
  { value: 'United States', label: 'United States', info: 'NYC/LA, Sephora niche' },
];
const UPLOAD_STORAGE_KEY = 'marketing_upload';

function safeParse(json) {
  try {
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

function cleanAskAnswer(answer) {
  return String(answer ?? '').replace(/\s*\(source:[^)]+\)/gi, '');
}

function downloadSampleCsv() {
  const content = createSampleMarketingCsv();
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sample-marketing-data.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getStoredAnalysis() {
  return (
    safeParse(localStorage.getItem(LAST_ANALYSIS_KEY)) ||
    safeParse(localStorage.getItem('lastAnalysis')) ||
    safeParse(localStorage.getItem('lastInsights'))
  );
}

function isValidAnalysis(analysis) {
  if (!analysis || typeof analysis !== 'object' || Array.isArray(analysis)) return false;

  const src = analysis?.insights ?? analysis ?? {};
  const kpis = src?.kpis ?? analysis?.kpis ?? null;
  const channelBreakdown =
    src?.channel_breakdown ?? src?.channelBreakdown ?? analysis?.channel_breakdown ?? analysis?.channelBreakdown;
  const insightsList = src?.insights ?? analysis?.insights;
  const summary = src?.summary ?? analysis?.summary;

  const hasKpis =
    kpis &&
    typeof kpis === 'object' &&
    Object.keys(kpis).length > 0;
  const hasChannels = Array.isArray(channelBreakdown) && channelBreakdown.length > 0;
  const hasInsights = Array.isArray(insightsList) ? insightsList.length > 0 : Boolean(insightsList && typeof insightsList === 'object' && Object.keys(insightsList).length > 0);
  const hasSummary = summary && typeof summary === 'object' && Object.keys(summary).length > 0;

  return Boolean(hasKpis || hasChannels || hasInsights || hasSummary);
}

function storeAnalysis(analysis) {
  if (!analysis) return;
  const value = JSON.stringify(analysis);
  localStorage.setItem(LAST_ANALYSIS_KEY, value);
  localStorage.setItem('lastAnalysis', value);
  localStorage.setItem('lastInsights', value);
  localStorage.removeItem(ACTIVE_DATASET_REMOVED_KEY);
}

function getStoredUpload() {
  return safeParse(localStorage.getItem(UPLOAD_STORAGE_KEY));
}

function clearStoredUpload() {
  localStorage.removeItem(UPLOAD_STORAGE_KEY);
}

function clearStoredAnalysis() {
  localStorage.removeItem(LAST_ANALYSIS_KEY);
  localStorage.removeItem('lastAnalysis');
  localStorage.removeItem('lastInsights');
}

function getStoredHistory() {
  const parsed = safeParse(localStorage.getItem(ANALYSIS_HISTORY_KEY));
  return Array.isArray(parsed) ? parsed : [];
}

function getHistoryDecisionStatuses(entry) {
  return {
    ...(entry?.analysis?.recommendation_statuses || {}),
    ...(entry?.recommendation_statuses || {}),
    ...(entry?.recommendationStatuses || {}),
  };
}

function mergeHistoryEntries(entries) {
  const oldestFirst = [...entries].sort((a, b) => (
    new Date(a?.createdAt || 0).getTime() - new Date(b?.createdAt || 0).getTime()
  ));
  const merged = [];
  oldestFirst.forEach((entry) => {
    if (!entry?.id) return;
    const fingerprint = getAnalysisDatasetFingerprint(entry);
    const duplicateIndex = merged.findIndex((candidate) =>
      String(candidate.id) === String(entry.id) ||
      Boolean(fingerprint && fingerprint === getAnalysisDatasetFingerprint(candidate)),
    );
    if (duplicateIndex < 0) {
      merged.push(entry);
      return;
    }

    const previous = merged[duplicateIndex];
    const statuses = {
      ...getHistoryDecisionStatuses(previous),
      ...getHistoryDecisionStatuses(entry),
    };
    const chatMessages = Array.isArray(entry.chatMessages) && entry.chatMessages.length
      ? entry.chatMessages
      : previous.chatMessages || [];
    const mergedEntry = {
      ...previous,
      ...entry,
      mergedIds: [...new Set([
        ...(previous.mergedIds || [previous.id]),
        ...(entry.mergedIds || [entry.id]),
      ].map(String))],
      recommendationStatuses: statuses,
      recommendation_statuses: statuses,
      recommendationsSavedAt: entry.recommendationsSavedAt || previous.recommendationsSavedAt,
      chatMessages,
      persisted: Boolean(previous.persisted || entry.persisted),
      persistedId: entry.persistedId || previous.persistedId ||
        (entry.persisted ? entry.id : previous.persisted ? previous.id : null),
      analysis: {
        ...previous.analysis,
        ...entry.analysis,
        ...(Object.keys(statuses).length ? { recommendation_statuses: statuses } : {}),
      },
    };
    merged[duplicateIndex] = mergedEntry;
  });
  return merged
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, 20);
}

function saveHistoryEntry(entry) {
  if (!entry) return [];
  const current = getStoredHistory();
  const fingerprint = getAnalysisDatasetFingerprint(entry);
  const isDatasetUpdate = Boolean(fingerprint && current.some(
    (item) => getAnalysisDatasetFingerprint(item) === fingerprint,
  ));
  const entryToSave = isDatasetUpdate
    ? { ...entry, createdAt: new Date().toISOString() }
    : entry;
  const next = mergeHistoryEntries([entryToSave, ...current]);
  localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(next));
  return next;
}

function makeHistoryEntry(analysisResult, insights, selectedMarket) {
  const scope = getAnalysisScope(analysisResult);
  const kpis = insights?.kpis || analysisResult?.kpis || {};
  const roi = kpis.roi ?? kpis.ROI ?? null;
  const contentHash = getAnalysisContentHash(analysisResult);
  const contentSummary = getAnalysisSummary(analysisResult);
  return {
    id: scope || `analysis-${Date.now()}`,
    market: analysisResult?.market || selectedMarket || 'Unknown',
    fileName: analysisResult?.file_name || analysisResult?.filename || analysisResult?.fileName || 'Uploaded data',
    createdAt: analysisResult?.created_at || new Date().toISOString(),
    roi,
    contentHash,
    contentSummary,
    analysis: { ...(analysisResult || {}), contentHash },
    persisted: false,
    saving: false,
  };
}

function numericOrNull(...values) {
  const value = values.find((candidate) => candidate !== null && candidate !== undefined && candidate !== '');
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function hasNumericValue(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

function sumField(rows, field) {
  if (rows.length === 0 || rows.some((row) => numericOrNull(row[field]) === null)) return null;
  return rows.reduce((total, row) => total + numericOrNull(row[field]), 0);
}

function percentChange(current, previous) {
  if (current === null || previous === null || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function getPeriodComparisons(trend) {
  if (trend.length < 14) return {};

  const previous = trend.slice(-14, -7);
  const current = trend.slice(-7);
  const previousSpend = sumField(previous, 'spend');
  const currentSpend = sumField(current, 'spend');
  const previousRevenue = sumField(previous, 'revenue');
  const currentRevenue = sumField(current, 'revenue');
  const periodRoi = (spend, revenue) =>
    spend !== null && revenue !== null && spend !== 0 ? ((revenue - spend) / spend) * 100 : null;

  const comparisons = {
    totalSpend: percentChange(currentSpend, previousSpend),
    totalRevenue: percentChange(currentRevenue, previousRevenue),
    roi: percentChange(
      periodRoi(currentSpend, currentRevenue),
      periodRoi(previousSpend, previousRevenue),
    ),
  };

  const previousClicks = sumField(previous, 'clicks');
  const previousImpressions = sumField(previous, 'impressions');
  const currentClicks = sumField(current, 'clicks');
  const currentImpressions = sumField(current, 'impressions');
  if (
    previousClicks !== null &&
    previousImpressions !== null &&
    previousImpressions !== 0 &&
    currentClicks !== null &&
    currentImpressions !== null &&
    currentImpressions !== 0
  ) {
    comparisons.ctr = percentChange(
      (currentClicks / currentImpressions) * 100,
      (previousClicks / previousImpressions) * 100,
    );
  }

  return comparisons;
}

function normalizeInsights(payload) {
  const src = payload?.insights ?? payload ?? {};
  const raw = src?.kpis ?? src ?? {};

  const channelSource =
    src.channel_breakdown ??
    src.channelBreakdown ??
    src.channelData ??
    src.channel_data ??
    src.channels ??
    [];
  const campaignSource =
    src.campaign_breakdown ??
    src.campaignBreakdown ??
    src.campaignData ??
    src.campaign_data ??
    src.top_campaigns ??
    src.topCampaigns ??
    [];

  const channelData = Array.isArray(channelSource)
    ? channelSource.map((item) => {
        const spend = numericOrNull(item.spend, item.total_spend);
        return {
          channel: item.channel ?? item.name ?? 'Unknown',
          spend,
          revenue: numericOrNull(item.revenue, item.total_revenue),
          conversions: numericOrNull(item.conversions, item.total_conversions),
          roi: spend === 0 ? null : numericOrNull(item.roi),
          clicks: numericOrNull(item.clicks, item.total_clicks),
        };
      })
    : [];
  const campaignData = Array.isArray(campaignSource)
    ? campaignSource.map((item) => {
        const spend = numericOrNull(item.spend, item.total_spend);
        const revenue = numericOrNull(item.revenue, item.total_revenue);
        const roi = numericOrNull(item.roi);
        return {
          campaign: item.campaign ?? item.campaign_name ?? item.campaignName ?? item.name ?? 'Unknown',
          spend,
          revenue,
          conversions: numericOrNull(item.conversions, item.total_conversions),
          roi: spend === 0
            ? null
            : roi ??
              (spend !== null && revenue !== null
                ? ((revenue - spend) / spend) * 100
                : null),
        };
      })
    : [];

  const trendSource = src.weeklyTrend ?? src.weekly_trend ?? src.trend ?? src.daily_trend ?? [];
  const weeklyTrend = Array.isArray(trendSource)
    ? trendSource.map((item) => ({
        date: String(item.date ?? item.day ?? item.label ?? ''),
        spend: numericOrNull(item.spend, item.total_spend),
        revenue: numericOrNull(item.revenue, item.total_revenue),
        conversions: numericOrNull(item.conversions, item.total_conversions),
        clicks: numericOrNull(item.clicks, item.total_clicks),
        impressions: numericOrNull(item.impressions, item.total_impressions),
      })).filter((item) => item.date)
    : [];

  const totalSpend =
    numericOrNull(raw.total_spend, raw.totalSpend) ??
    sumField(channelData, 'spend') ??
    sumField(weeklyTrend, 'spend');
  const totalRevenue =
    numericOrNull(raw.total_revenue, raw.totalRevenue) ??
    sumField(channelData, 'revenue') ??
    sumField(weeklyTrend, 'revenue');
  const clicks =
    numericOrNull(raw.total_clicks, raw.clicks) ??
    sumField(channelData, 'clicks') ??
    sumField(weeklyTrend, 'clicks');
  const impressions =
    numericOrNull(raw.total_impressions, raw.impressions) ??
    sumField(weeklyTrend, 'impressions');
  const conversions =
    numericOrNull(raw.total_conversions, raw.conversions) ??
    sumField(channelData, 'conversions') ??
    sumField(weeklyTrend, 'conversions');
  const rankedChannels = channelData
    .filter((channel) => channel.revenue !== null)
    .sort((a, b) => a.revenue - b.revenue);
  const derivedBest = rankedChannels[rankedChannels.length - 1]?.channel ?? null;
  const derivedRoi =
    totalSpend !== null && totalRevenue !== null && totalSpend !== 0
      ? ((totalRevenue - totalSpend) / totalSpend) * 100
      : null;
  const derivedCtr = clicks !== null && impressions !== null && impressions !== 0
    ? (clicks / impressions) * 100
    : null;
  const kpis = {
    totalSpend,
    totalRevenue,
    roi: totalSpend === 0 ? null : numericOrNull(raw.roi) ?? derivedRoi,
    ctr: numericOrNull(raw.ctr, raw.avg_ctr, raw.avgCTR, raw.avgCtr) ?? derivedCtr,
    cpc:
      numericOrNull(raw.cpc, raw.avg_cpc) ??
      (totalSpend !== null && clicks !== null && clicks !== 0
        ? totalSpend / clicks
        : null),
    conversions,
    clicks,
    impressions,
    costPerConversion:
      numericOrNull(raw.cost_per_conversion, raw.costPerConversion) ??
      (totalSpend !== null && conversions !== null && conversions !== 0
        ? totalSpend / conversions
        : null),
  };

  return {
    kpis,
    channelData,
    campaignData,
    weeklyTrend,
    bestChannel: src.bestChannel ?? src.best_channel ?? derivedBest,
  };
}

function getMarketKey(value) {
  const market = String(value || '').toLowerCase().replace(/[^a-z]/g, '');
  if (market.includes('china')) return 'China';
  if (market.includes('unitedkingdom') || market === 'uk' || market.includes('london')) return 'United Kingdom (London)';
  if (market.includes('chile')) return 'Chile';
  if (market.includes('unitedstates') || market === 'us' || market === 'usa') return 'United States';
  return Object.keys(MARKET_INFO).find((key) => key.toLowerCase() === String(value || '').toLowerCase()) || String(value || 'Unknown');
}

function formatHistoryMoney(value) {
  const number = Number(value);
  return hasNumericValue(value)
    ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(number)
    : 'N/A';
}

function getCampaignLabel(entry) {
  const analysis = entry?.analysis || {};
  const name = analysis.campaign_name || analysis.campaign || analysis.campaignName;
  if (name) return String(name);
  return String(entry?.fileName || 'Uploaded data')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ');
}

function normalizeRecommendations(payload, channelData = [], campaignData = []) {
  const list = payload?.recommendations ?? payload?.data ?? payload;
  if (!Array.isArray(list)) {
    throw new Error('AI did not return a valid recommendations list.');
  }
  const distinct = deduplicateRecommendations(list, channelData, campaignData);
  return {
    recommendations: distinct,
    hasFilteredDuplicates: distinct.length < list.length,
  };
}

function validateMarketIcpResponse(payload) {
  if (
    payload?.status === 'insufficient_data' &&
    typeof payload.message === 'string' &&
    payload.message.trim()
  ) {
    return payload;
  }
  const who = payload?.who;
  if (
    payload?.status !== 'generated' ||
    !who ||
    typeof who !== 'object' ||
    !['age_band', 'motivation', 'occasion', 'evidence'].every(
      (field) => typeof who[field] === 'string' && who[field].trim(),
    ) ||
    typeof payload.behaviour !== 'string' ||
    !payload.behaviour.trim() ||
    !Array.isArray(payload.best_channels) ||
    payload.best_channels.length === 0 ||
    !payload.best_channels.every(
      (channel) =>
        channel &&
        typeof channel.channel === 'string' &&
        channel.channel.trim() &&
        typeof channel.why === 'string' &&
        channel.why.trim(),
    ) ||
    !Array.isArray(payload.what_not_to_do) ||
    payload.what_not_to_do.length !== 3 ||
    !payload.what_not_to_do.every((action) => typeof action === 'string' && action.trim())
  ) {
    throw new Error('The backend returned an incomplete ICP profile.');
  }
  return payload;
}

const evidenceFieldAliases = {
  spend: ['spend', 'totalspend', 'investment', 'cost'],
  revenue: ['revenue', 'totalrevenue', 'sales'],
  roi: ['roi', 'returnoninvestment'],
  roas: ['roas', 'returnonspend', 'returnonadspend'],
  conversionRate: ['conversionrate', 'cvr', 'cr'],
  conversions: ['conversion', 'conversions', 'totalconversions', 'orders'],
  clicks: ['click', 'clicks', 'totalclicks'],
  impressions: ['impression', 'impressions', 'totalimpressions'],
  ctr: ['ctr', 'clickthroughrate'],
  cpc: ['cpc', 'costperclick'],
  costPerConversion: ['costperconversion', 'costperacquisition', 'cpa'],
};

const evidenceMetricPatterns = [
  [/\bcost\s+per\s+(?:conversion|acquisition)\b|\bcpa\b/i, 'costPerConversion'],
  [/\bcost\s+per\s+click\b|\bcpc\b/i, 'cpc'],
  [/\bclick[\s-]*through\s+rate\b|\bctr\b/i, 'ctr'],
  [/\breturn\s+on\s+(?:ad\s+)?spend\b|\broas\b/i, 'roas'],
  [/\bconversion\s+rate\b|\bcvr\b/i, 'conversionRate'],
  [/\breturn\s+on\s+investment\b|\broi\b/i, 'roi'],
  [/\b(?:spend|spent|spending|investment|costs?)\b/i, 'spend'],
  [/\b(?:revenue|sales|returned)\b/i, 'revenue'],
  [/\b(?:conversions?|orders?)\b/i, 'conversions'],
  [/\bclicks?\b/i, 'clicks'],
  [/\bimpressions?\b/i, 'impressions'],
];

function normalizeEvidenceKey(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getEvidenceFields(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return {};
  const aliases = new Map(
    Object.entries(evidenceFieldAliases).flatMap(([field, names]) =>
      names.map((name) => [name, field]),
    ),
  );
  return Object.entries(record).reduce((fields, [key, value]) => {
    const field = aliases.get(normalizeEvidenceKey(key));
    const number = numericOrNull(value);
    if (field && number !== null && fields[field] === undefined) fields[field] = number;
    return fields;
  }, {});
}

function collectEvidenceRecords(evidence) {
  const totals = [];
  const entities = [];
  const arrayTypes = new Map([
    ['campaignbreakdown', 'campaign'],
    ['campaigns', 'campaign'],
    ['topcampaigns', 'campaign'],
    ['campaigndata', 'campaign'],
    ['channelbreakdown', 'channel'],
    ['channels', 'channel'],
    ['channeldata', 'channel'],
  ]);

  const visit = (value, key = '') => {
    if (Array.isArray(value)) {
      const entityType = arrayTypes.get(normalizeEvidenceKey(key));
      if (entityType) {
        value.forEach((record) => {
          if (!record || typeof record !== 'object' || Array.isArray(record)) return;
          const names = entityType === 'campaign'
            ? [record.campaign, record.campaign_name, record.campaignName, record.name]
            : [record.channel, record.name];
          const name = names.find((candidate) => typeof candidate === 'string' && candidate.trim());
          const fields = getEvidenceFields(record);
          if (name && Object.keys(fields).length) {
            entities.push({ type: entityType, name: name.trim(), fields });
          }
        });
      }
      value.forEach((item) => visit(item));
      return;
    }
    if (!value || typeof value !== 'object') return;

    if (normalizeEvidenceKey(key) === 'kpis') {
      const fields = getEvidenceFields(value);
      if (Object.keys(fields).length) totals.push(fields);
    }
    if (typeof value.market === 'string' && value.kpis) {
      const fields = getEvidenceFields(value.kpis);
      if (Object.keys(fields).length) {
        entities.push({ type: 'market', name: value.market, fields });
      }
    }
    Object.entries(value).forEach(([childKey, child]) => visit(child, childKey));
  };

  visit(evidence);
  return { totals, entities };
}

function getMetricNearNumber(sentence, start, end) {
  const left = Math.max(0, start - 60);
  const right = Math.min(sentence.length, end + 60);
  const context = sentence.slice(left, right);
  const matches = [];
  evidenceMetricPatterns.forEach(([pattern, field]) => {
    for (const match of context.matchAll(new RegExp(pattern.source, pattern.flags + (pattern.flags.includes('g') ? '' : 'g')))) {
      const matchStart = left + match.index;
      const matchEnd = matchStart + match[0].length;
      const distance = Math.max(start - matchEnd, matchStart - end, 0);
      matches.push({ distance, field });
    }
  });
  return matches.sort((a, b) => a.distance - b.distance)[0]?.field || null;
}

function numberMatchesEvidence(value, expected) {
  return value === expected || (
    expected !== 0 &&
    Math.abs(value - expected) <= Math.abs(expected) * 0.005
  );
}

function getUngroundedNumbers(answer, evidence) {
  const { totals, entities } = collectEvidenceRecords(evidence);
  const withoutSourcePaths = String(answer).replace(
    /\b(?:campaign_breakdown|channel_breakdown|daily_trend|kpis)\s*\[\s*\d+\s*\](?:\.[A-Za-z_]\w*)?/gi,
    '',
  );
  const withoutListMarkers = withoutSourcePaths.replace(/(^|\n)\s*\d+[.)]\s+/g, '$1');
  const sentences = withoutListMarkers.split(/(?<=[.!?;])\s+|\n+/);
  const mismatches = [];

  sentences.forEach((sentence) => {
    const normalized = sentence.replace(/[¥$£€,％%]/g, '');
    const numberPattern = /[-+]?(?:\d+(?:\.\d+)?|\.\d+)/g;
    for (const match of normalized.matchAll(numberPattern)) {
      const token = match[0];
      const value = Number(token);
      const listMarker = normalized.match(/^\s*\d+[.)]\s+/);
      if (listMarker && match.index < listMarker[0].length) continue;

      const matchingEntities = [];
      entities.forEach((entity) => {
        let position = sentence.toLowerCase().indexOf(entity.name.toLowerCase());
        while (position !== -1) {
          const end = position + entity.name.length;
          if (position <= match.index && match.index < end) break;
          matchingEntities.push({
            ...entity,
            distance: Math.max(match.index - end, position - (match.index + token.length), 0),
            position,
          });
          position = sentence.toLowerCase().indexOf(entity.name.toLowerCase(), position + 1);
        }
      });
      const entity = matchingEntities.sort((a, b) => a.distance - b.distance)[0];
      const field = getMetricNearNumber(sentence, match.index, match.index + token.length);

      if (entity) {
        if (!field || !numberMatchesEvidence(value, entity.fields[field])) {
          mismatches.push({ token, value, entity: entity.name, entityType: entity.type, field });
        }
        continue;
      }

      if (/\b(?:campaign|channel)\b/i.test(sentence)) {
        mismatches.push({
          token,
          value,
          entity: 'unspecified campaign or channel',
          field,
        });
        continue;
      }
      if (!field || !totals.some((record) =>
        record[field] !== undefined && numberMatchesEvidence(value, record[field]),
      )) {
        mismatches.push({ token, value, entity: 'analysis total', field });
      }
    }
  });
  return mismatches;
}

async function generateComparisonSynthesis(comparisonInput, { signal } = {}) {
  const deterministic = comparisonInput && Array.isArray(comparisonInput.entries)
    ? comparisonInput
    : compareAnalyses(Array.isArray(comparisonInput) ? comparisonInput : []);
  const campaignBreakdown = deterministic.entries
    .flatMap((entry) => [entry.bestCampaign, entry.worstCampaign])
    .filter(Boolean)
    .map((item) => ({
      campaign: item.name,
      spend: item.spend,
      revenue: item.revenue,
      roi: item.roi,
    }));
  const channelBreakdown = deterministic.entries
    .flatMap((entry) => [entry.bestChannel, entry.worstChannel])
    .filter(Boolean)
    .map((item) => ({
      channel: item.name,
      spend: item.spend,
      revenue: item.revenue,
      roi: item.roi,
      conversions: item.conversions,
    }));
  const comparisonSummary = {
    status: deterministic.status,
    overallWinner: deterministic.overallWinner,
    overallWinnerReason: deterministic.overallWinnerReason,
    metricWinners: deterministic.metricWinners,
    entries: deterministic.entries.map((entry) => ({
      id: entry.id,
      market: entry.market,
      currency: entry.currency,
      kpis: entry.kpis,
    })),
    deltas: deterministic.deltas,
    warnings: deterministic.warnings,
  };
  const deltaTotals = deterministic.deltas
    .filter((delta) => delta.deltaValue !== null)
    .flatMap((delta) => {
      const field = delta.metric === 'conversionRate'
        ? 'conversionRate'
        : delta.metric === 'cpa'
          ? 'costPerConversion'
          : delta.metric;
      return [{ kpis: { [field]: delta.deltaValue } }];
    });
  const evidence = {
    comparison: comparisonSummary,
    campaign_breakdown: campaignBreakdown,
    channel_breakdown: channelBreakdown,
    delta_totals: deltaTotals,
  };
  const selectedMarkets = new Set(deterministic.entries.map((entry) => getMarketKey(entry.market)));
  const prompt = [
    'You are writing a concise executive comparison insight for Maison Allélique.',
    'Only use numbers from the PROVIDED comparison JSON. Do NOT calculate new numbers.',
    'Do NOT mix totals with campaign/channel numbers.',
    "If a number is not in provided JSON, say 'Not available in provided data', do NOT guess.",
    "If winner is 'tie', say it is a tie, do NOT pick one as winner.",
    'If winner is null, say winner cannot be determined and explain why.',
    'Do not mention markets outside the selected analyses.',
    'Answer these three questions in three short sections:',
    '1. Why is the winner better? Use the calculated comparison numbers as evidence.',
    '2. Where are we spending inefficiently? Name the worst campaign/channel and its ROI.',
    '3. What should Maison Allélique consider doing next? Keep ultra-luxury positioning and selective distribution in mind.',
  ].join('\n');
  const response = await askQuestion(prompt, {
    market: deterministic.entries.map((entry) => entry.market).join(' vs '),
    analysis: evidence,
    signal,
  });
  const answer = typeof response === 'string'
    ? response
    : String(response?.answer || response?.response || response?.message || '');
  if (!answer.trim()) throw new Error('AI returned an empty synthesis.');

  const unverifiedNumbers = getUngroundedNumbers(answer, evidence);
  if (unverifiedNumbers.length) {
    console.warn('Market comparison synthesis contains unverified numbers.', {
      numbers: unverifiedNumbers,
    });
    throw new Error('Synthesis contains unverified numbers.');
  }
  const marketAliases = {
    China: ['China'],
    Chile: ['Chile'],
    'United States': ['United States', 'USA', 'US'],
    'United Kingdom (London)': ['United Kingdom', 'UK', 'London'],
  };
  const mentionsUnselectedMarket = Object.entries(marketAliases).some(([market, aliases]) =>
    !selectedMarkets.has(market) &&
    aliases.some((alias) => new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(answer)),
  );
  if (mentionsUnselectedMarket) {
    throw new Error('Synthesis mentions a market outside the selected analyses.');
  }
  return answer;
}

function formatDateRangeLabel(range) {
  if (!range?.start || !range?.end) return '';
  return getDateRange([range.start, range.end])?.label ?? '';
}

function filterByDateRange(rows, range) {
  if (!range?.start || !range?.end) return rows;
  return rows.filter((row) => {
    const date = normalizeDateValue(row.date);
    return date && date >= range.start && date <= range.end;
  });
}

function summarizeTrend(trend, fallback = null) {
  const spend = sumField(trend, 'spend');
  const revenue = sumField(trend, 'revenue');
  const clicks = sumField(trend, 'clicks');
  const impressions = sumField(trend, 'impressions');
  return {
    totalSpend: spend ?? fallback?.totalSpend ?? null,
    totalRevenue: revenue ?? fallback?.totalRevenue ?? null,
    roi:
      spend !== null && revenue !== null
        ? spend === 0 ? null : ((revenue - spend) / spend) * 100
        : fallback?.roi ?? null,
    ctr:
      clicks !== null && impressions !== null
        ? impressions === 0 ? null : (clicks / impressions) * 100
        : fallback?.ctr ?? null,
    clicks: clicks ?? fallback?.clicks ?? null,
    impressions: impressions ?? fallback?.impressions ?? null,
    conversions: sumField(trend, 'conversions') ?? fallback?.conversions ?? null,
  };
}

export default function Dashboard({
  routeStep = 1,
  selectedMarket: propSelectedMarket,
  onMarketChange,
  onHistoryCountChange = NOOP,
  onDatasetAvailabilityChange = NOOP,
  datasetNotice = '',
  sidebarAction = null,
  onSidebarActionHandled = () => {},
  recommendationStatusesByScope = {},
  onRecommendationStatusChange = () => {},
  onRecommendationStatusesLoaded = NOOP,
  recommendationsChatOpen = false,
  onRecommendationsChatOpenChange = () => {},
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [localMarket, setLocalMarket] = useState(null);
  const selectedMarket = propSelectedMarket ?? localMarket;
  const setSelectedMarket = onMarketChange ?? setLocalMarket;
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatAskError, setChatAskError] = useState(null);
  const chatError = chatAskError?.error || '';
  const [chatOpen, setChatOpen] = useState(true);
  const [aiHealthStatus, setAiHealthStatus] = useState('checking');
  const [comparisonChatAnalysis, setComparisonChatAnalysis] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyRef = useRef(null);
  const askAiRef = useRef(null);
  const activeDatasetRequestIdRef = useRef(0);
  const analysisRequestInFlightRef = useRef(false);
  const chatRequestInFlightRef = useRef(false);
  const [analysisHistory, setAnalysisHistory] = useState(() => {
    const items = getStoredHistory();
    return mergeHistoryEntries(items.map((item) => {
      const analysis = item?.analysis || item;
      const contentHash = item?.contentHash || getAnalysisContentHash(analysis);
      const contentSummary = item?.contentSummary || getAnalysisSummary(analysis);
      return {
        ...item,
        contentHash,
        contentSummary,
        persisted: item?.persisted === true,
        saving: false,
        analysis: { ...(analysis || {}), contentHash },
      };
    }));
  });
  const [compareIds, setCompareIds] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyRetryCount, setHistoryRetryCount] = useState(0);
  const [analysisToDelete, setAnalysisToDelete] = useState(null);
  const [deletingAnalysisIds, setDeletingAnalysisIds] = useState({});
  const [deleteToast, setDeleteToast] = useState(null);

  const updateHistoryEntryPersistence = (target, updates) => {
    const fingerprint = getAnalysisDatasetFingerprint(target);
    setAnalysisHistory((previous) => {
      const next = previous.map((entry) => {
        const matchesId = String(entry.id) === String(target.id);
        const matchesDataset = fingerprint &&
          fingerprint === getAnalysisDatasetFingerprint(entry);
        return matchesId || matchesDataset ? { ...entry, ...updates } : entry;
      });
      localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  };

  const persistAnalysisEntry = async (entry, payload) => {
    if (!isSupabaseConfigured) {
      updateHistoryEntryPersistence(entry, {
        persisted: false,
        persistedId: null,
        saving: false,
        saveError: null,
      });
      return null;
    }

    updateHistoryEntryPersistence(entry, {
      persisted: false,
      persistedId: null,
      saving: true,
      saveError: null,
    });
    try {
      const saved = await saveAnalysisToDb(payload);
      if (saved?.id == null) {
        throw new Error('Analysis save did not return a database ID.');
      }
      updateHistoryEntryPersistence(entry, {
        persisted: true,
        persistedId: String(saved.id),
        saving: false,
        saveError: null,
      });
      return saved;
    } catch (error) {
      updateHistoryEntryPersistence(entry, {
        persisted: false,
        persistedId: null,
        saving: false,
        saveError: 'Failed to save',
      });
      throw error;
    }
  };

  useEffect(() => {
    onHistoryCountChange(analysisHistory.length);
  }, [analysisHistory.length, onHistoryCountChange]);

  useEffect(() => {
    const stored = getStoredHistory();
    const normalized = mergeHistoryEntries(stored.map((item) => {
      const analysis = item?.analysis || item;
      const contentHash = item?.contentHash || getAnalysisContentHash(analysis);
      const contentSummary = item?.contentSummary || getAnalysisSummary(analysis);
      return {
        ...item,
        contentHash,
        contentSummary,
        persisted: item?.persisted === true,
        saving: false,
        analysis: { ...(analysis || {}), contentHash },
      };
    }));
    if (JSON.stringify(normalized) !== JSON.stringify(stored)) {
      localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(normalized));
    }
  }, []);

  useEffect(() => {
    if (!deleteToast) return undefined;
    const timeoutId = window.setTimeout(() => setDeleteToast(null), 3500);
    return () => window.clearTimeout(timeoutId);
  }, [deleteToast]);

  useEffect(() => {
    let cancelled = false;
    const loadHistory = async () => {
      try {
        const res = await getAnalysisHistory(USER_ID);
        if (res?.success === false) {
          throw new Error('Analysis history request was unsuccessful.');
        }
        const rows = Array.isArray(res?.analyses)
          ? res.analyses
          : Array.isArray(res?.history)
            ? res.history
            : Array.isArray(res)
              ? res
              : null;
        if (!rows) throw new Error('Analysis history response was invalid.');
        if (!cancelled && rows.length > 0) {
          const mapped = rows.map((row) => {
            const analysis = row?.raw_response || row?.analysis || row;
            const insightsObj = normalizeInsights(analysis);
            const contentHash = row?.contentHash || row?.content_hash || getAnalysisContentHash(analysis);
            const contentSummary = row?.contentSummary || getAnalysisSummary(analysis);
            return {
              id: String(row?.id || getAnalysisScope(analysis) || `${row?.file_name || 'analysis'}-${row?.created_at || Math.random()}`),
              market: analysis?.market || row?.market || 'Unknown',
              fileName: row?.file_name || analysis?.file_name || analysis?.filename || 'Uploaded data',
              createdAt: row?.created_at || analysis?.created_at || new Date().toISOString(),
              roi: insightsObj?.kpis?.roi ?? row?.kpis?.roi ?? null,
              contentHash,
              contentSummary,
              analysis: { ...(analysis || {}), contentHash },
              persisted: true,
              persistedId: row?.id == null ? undefined : String(row.id),
              saving: false,
            };
          });
          setAnalysisHistory((previous) => {
            const merged = mergeHistoryEntries([...mapped, ...previous]);
            localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(merged));
            return merged;
          });
        }
        if (!cancelled) setHistoryLoaded(true);
      } catch (error) {
        console.error('Could not load analysis history:', error);
        if (!cancelled) {
          setHistoryLoaded(false);
          setHistoryError('Could not load Analysis History. Please check your connection and retry.');
        }
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    };
    loadHistory();
    return () => { cancelled = true; };
  }, [historyRetryCount]);

  // Lazy init from localStorage so refresh on /results or /recommendations doesn't flash to upload.
  const [analysisRaw, setAnalysisRaw] = useState(() => {
    if (routeStep === 1) return null;
    const stored = getStoredAnalysis();
    return isValidAnalysis(stored) ? stored : null;
  });
  const [insights, setInsights] = useState(() => {
    if (routeStep === 1) return null;
    const stored = getStoredAnalysis();
    return isValidAnalysis(stored) ? normalizeInsights(stored) : null;
  });

  useEffect(() => {
    if ((routeStep === 2 || routeStep === 3) && !selectedMarket && analysisRaw?.market) {
      setSelectedMarket(analysisRaw.market);
    }
  }, [analysisRaw, routeStep, selectedMarket, setSelectedMarket]);

  // Restore uploaded file from localStorage (browser-local only).
  const [selectedFile, setSelectedFile] = useState(() => {
    const stored = getStoredUpload();
    if (stored?.name && typeof stored.content === 'string') {
      try {
        return new File([stored.content], stored.name, {
          type: stored.type || 'text/csv',
          lastModified: stored.lastModified || Date.now(),
        });
      } catch {
        return null;
      }
    }
    return null;
  });
  const [fileContent, setFileContent] = useState(() => getStoredUpload()?.content || '');
  const [selectedDateRange, setSelectedDateRange] = useState(null);
  const [draftDateRange, setDraftDateRange] = useState({ start: '', end: '' });
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [dateRangeError, setDateRangeError] = useState('');
  const [exportError, setExportError] = useState('');

  const [uploadError, setUploadError] = useState('');
  const [fileInvalid, setFileInvalid] = useState(false);
  const [fileParsing, setFileParsing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [loadingMarketIcp, setLoadingMarketIcp] = useState(false);
  const [recommendationError, setRecommendationError] = useState('');
  const [hasFilteredDuplicateRecommendations, setHasFilteredDuplicateRecommendations] = useState(false);
  const [recommendationRetryCount, setRecommendationRetryCount] = useState(0);
  const [loadedRecommendationScopes, setLoadedRecommendationScopes] = useState({});
  const [recommendationStatusErrors, setRecommendationStatusErrors] = useState({});
  const [recommendations, setRecommendations] = useState([]);
  const [marketIcpData, setMarketIcpData] = useState(null);
  const [marketIcpError, setMarketIcpError] = useState('');
  const marketIcpRequestRef = useRef(null);
  const marketIcpRequestVersionRef = useRef(0);
  const [restoring, setRestoring] = useState(false);

  const handleAskAi = async (questionOverride, analysisOverride, isRetry = false) => {
    const question = String(questionOverride ?? chatInput).trim();
    if (
      !question ||
      chatLoading ||
      chatRequestInFlightRef.current ||
      (routeStep === 2 && (aiHealthStatus !== 'available' || !hasSelectedMarketAnalysis))
    ) return;

    if (!isRetry) {
      setChatMessages((previous) => [
        ...previous.filter((message) => !message.isError),
        { role: 'user', content: question },
      ]);
    }
    setChatInput('');
    setChatAskError(null);
    setChatLoading(true);
    chatRequestInFlightRef.current = true;
    let retryAnalysis = analysisOverride;

    try {
      const analysis =
        analysisOverride ||
        (routeStep === 2 ? selectedMarketAnalysis : analysisRaw) ||
        { insights, kpis: filteredKpis, market: selectedMarket };
      retryAnalysis = analysis;
      const history = chatMessages
        .filter((message) =>
          (message.role === 'user' || message.role === 'assistant') &&
          !message.isError &&
          typeof message.content === 'string' &&
          message.content.trim(),
        )
        .slice(-6)
        .map(({ role, content }) => ({ role, content }));
      const activeMarket = analysisOverride?.market || selectedMarket || analysis?.market;
      const currentMarket = getMarketKey(activeMarket);
      const previousMarketEntry = analysisHistory.find((entry) => {
        const previousMarket = getMarketKey(entry.market || entry.analysis?.market);
        return (
          previousMarket !== 'Unknown' &&
          previousMarket !== currentMarket &&
          isValidAnalysis(entry.analysis)
        );
      });
      const compare_data = previousMarketEntry
        ? {
            market: previousMarketEntry.market || previousMarketEntry.analysis?.market,
            file_name: previousMarketEntry.fileName,
            analysis: previousMarketEntry.analysis,
          }
        : undefined;

      const response = await askQuestion(question, {
        market: activeMarket,
        analysis,
        history,
        compare_data,
      });

      let answer = '';
      if (typeof response === 'string') {
        answer = response;
      } else if (response?.answer || response?.response || response?.message) {
        answer = String(response.answer || response.response || response.message);
        const evidence = response.evidence || response.reason;
        const nextAction = response.next_action || response.nextAction || response.action;
        if (evidence && !String(answer).includes(evidence)) {
          answer += `\n\nEvidence:\n${evidence}`;
        }
        if (nextAction && !String(answer).includes(nextAction)) {
          answer += `\n\nNext Action:\n${nextAction}`;
        }
      } else if (response?.evidence || response?.next_action || response?.nextAction) {
        const evidence = response.evidence || response.reason || '';
        const nextAction = response.next_action || response.nextAction || response.action || '';
        answer = `Evidence:\n${evidence}\n\nNext Action:\n${nextAction}`;
      } else {
        answer = JSON.stringify(response, null, 2);
      }

      answer = cleanAskAnswer(answer);
      if (!String(answer || '').trim()) {
        throw new Error('AI returned an empty answer.');
      }

      const numericEvidence = routeStep === 2
        ? {
            kpis: filteredKpis,
            channels: filteredChannelData,
            campaigns: filteredCampaignData,
            trend: filteredTrend,
            rows: filteredCsvRows.map((row) => row.raw),
          }
        : analysis;
      const unverifiedNumbers = routeStep === 2
        ? getUngroundedNumbers(answer, numericEvidence)
        : [];
      if (unverifiedNumbers.length > 0) {
        console.warn('Ask AMIA answer contains numeric claims with unverified attribution.', {
          numbers: unverifiedNumbers,
        });
      }

      const assistantMessage = {
        role: 'assistant',
        content: answer,
        hasVerificationWarning: unverifiedNumbers.length > 0,
        ...(unverifiedNumbers.length > 0 ? { retryQuestion: question, retryAnalysis } : {}),
      };
      const nextChatMessages = isRetry
        ? [...chatMessages.filter((message) => !message.isError), assistantMessage]
        : [...chatMessages.filter((message) => !message.isError), { role: 'user', content: question }, assistantMessage];
      setChatMessages(nextChatMessages);
      const chatAnalysisScope = getAnalysisScope(analysis);
      if (chatAnalysisScope) {
        setAnalysisHistory((previous) => {
          const next = previous.map((entry) =>
            entry.id === chatAnalysisScope || getAnalysisScope(entry.analysis) === chatAnalysisScope
              ? { ...entry, chatMessages: nextChatMessages }
              : entry,
          );
          localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(next));
          return next;
        });
      }
    } catch (error) {
      console.error('Ask AI failed:', error);
      setChatAskError({
        question,
        analysis: retryAnalysis,
        error: 'Something went wrong, please retry',
      });
    } finally {
      chatRequestInFlightRef.current = false;
      setChatLoading(false);
    }
  };

  const activeStep = routeStep;
  const visibleChatMessages = chatMessages.filter((message) => !message.isError);
  const isRecommendationsStep = activeStep === 3;
  const hasAnalysis = Boolean(isValidAnalysis(analysisRaw) && insights);
  const recommendationsMarket = selectedMarket || analysisRaw?.market;
  const selectedMarketKey = getMarketKey(recommendationsMarket);
  const currentAnalysisMatchesMarket =
    isValidAnalysis(analysisRaw) &&
    (!analysisRaw?.market || getMarketKey(analysisRaw.market) === selectedMarketKey);
  const savedMarketAnalysis = analysisHistory.find(
    (entry) =>
      getMarketKey(entry.market || entry.analysis?.market) === selectedMarketKey &&
      isValidAnalysis(entry.analysis),
  );
  const selectedMarketAnalysis = currentAnalysisMatchesMarket
    ? analysisRaw
    : savedMarketAnalysis?.analysis || null;
  const hasSelectedMarketAnalysis = Boolean(isValidAnalysis(selectedMarketAnalysis));
  const uploadNotice = selectedFile ? '' : datasetNotice || location.state?.notice || '';

  const retryMarketIcp = async () => {
    const request = marketIcpRequestRef.current;
    if (!request || loadingMarketIcp) return;

    const requestVersion = ++marketIcpRequestVersionRef.current;
    setLoadingMarketIcp(true);
    setMarketIcpError('');
    try {
      const result = await generateMarketIcpProfile(request);
      if (requestVersion === marketIcpRequestVersionRef.current) {
        setMarketIcpData(validateMarketIcpResponse(result));
      }
    } catch (error) {
      console.error('Market ICP retry error:', error);
      if (requestVersion === marketIcpRequestVersionRef.current) {
        setMarketIcpError(error.message || 'ICP generation failed, please retry.');
      }
    } finally {
      if (requestVersion === marketIcpRequestVersionRef.current) {
        setLoadingMarketIcp(false);
      }
    }
  };

  useEffect(() => {
    if (activeStep !== 2) return undefined;

    let cancelled = false;
    setAiHealthStatus('checking');
    checkAiHealth()
      .then((health) => {
        if (cancelled) return;
        if (health?.status === 'ok' && health?.ai_available === true) {
          setAiHealthStatus('available');
        } else {
          console.warn('AI unavailable: backend health check reports the service is not configured.');
          setAiHealthStatus('unavailable');
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.warn('AI unavailable: backend health check failed.', error);
        setAiHealthStatus('unavailable');
      });

    return () => {
      cancelled = true;
    };
  }, [activeStep]);

  const completedSteps = useMemo(() => {
    const done = [];
    if (activeStep > 1 && (hasAnalysis || selectedFile)) done.push(1);
    if (activeStep > 2 && hasAnalysis) done.push(2);
    return done;
  }, [activeStep, hasAnalysis, selectedFile]);

  // Restore analysis on /results or /recommendations if missing (refresh/direct link).
  // Guard: only show results/recommendations when a VALID analysis exists.
  useEffect(() => {
    if (activeStep === 1 || activeStep === 4 || activeStep === 5) return;
    if (isValidAnalysis(analysisRaw) && insights) return;

    let cancelled = false;
    const restore = async () => {
      const local = getStoredAnalysis();
      if (isValidAnalysis(local)) {
        if (!cancelled) {
          setAnalysisRaw(local);
          setInsights(normalizeInsights(local));
          onDatasetAvailabilityChange(true);
          setRestoring(false);
        }
        return;
      }

      setRestoring(true);
      try {
        // Use Supabase only when no valid browser cache is available.
        if (isSupabaseConfigured) {
          try {
            const dbRow = await getLatestAnalysisFromDb(USER_ID);
              const restoredPayload = dbRow?.raw_response || dbRow?.insights || dbRow;
              const payload =
                restoredPayload &&
                typeof restoredPayload === 'object' &&
                !restoredPayload.client_analysis_id
                  ? {
                      ...restoredPayload,
                      client_analysis_id: String(dbRow?.id || getAnalysisScope(restoredPayload)),
                    }
                  : restoredPayload;
            if (isValidAnalysis(payload)) {
              if (!cancelled) {
                setAnalysisRaw(payload);
                setInsights(normalizeInsights(payload));
                storeAnalysis(payload);
                onDatasetAvailabilityChange(true);
              }
              return;
            }
          } catch (dbError) {
            console.error('Failed to load latest analysis from Supabase:', dbError);
          }
        } else {
          console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
        }

        // Check the cache again in case it was written while the database request was pending.
        const cached = getStoredAnalysis();
        if (isValidAnalysis(cached)) {
          if (!cancelled) {
            setAnalysisRaw(cached);
            setInsights(normalizeInsights(cached));
            onDatasetAvailabilityChange(true);
          }
          return;
        }

        // No valid analysis -> go to upload (even if an uploaded file exists).
        if (!cancelled) navigate('/', { replace: true });
      } catch (error) {
        console.warn('No valid analysis found, redirecting to upload:', error);
        if (!cancelled) navigate('/', { replace: true });
      } finally {
        if (!cancelled) setRestoring(false);
      }
    };

    restore();
    return () => {
      cancelled = true;
    };
  }, [activeStep, analysisRaw, insights, navigate, onDatasetAvailabilityChange]);

  // Load recommendations and ICP from their existing backend endpoints.
  useEffect(() => {
    if (activeStep !== 3) return;
    const requestMarket =
      recommendationsMarket || selectedMarketAnalysis?.market || analysisRaw?.market;
    if (!requestMarket) return undefined;

    const routeAnalysis = location.state?.insights;
    const routeAnalysisMatchesMarket =
      isValidAnalysis(routeAnalysis) &&
      (!routeAnalysis.market || getMarketKey(routeAnalysis.market) === getMarketKey(requestMarket));
    const insightsForRecs = routeAnalysisMatchesMarket ? routeAnalysis : selectedMarketAnalysis;

    let cancelled = false;
    if (!isValidAnalysis(insightsForRecs)) {
      setRecommendations([]);
      setRecommendationError(`No saved analysis is available for ${requestMarket}.`);
      setLoadingRecommendations(false);
      setMarketIcpData(null);
      setMarketIcpError('');
      setLoadingMarketIcp(false);
      return undefined;
    }

    const icpRequest = { analysis: insightsForRecs, market: requestMarket };
    marketIcpRequestRef.current = icpRequest;
    const icpRequestVersion = ++marketIcpRequestVersionRef.current;

    const load = () => {
      setLoadingRecommendations(true);
      setLoadingMarketIcp(true);
      setRecommendationError('');
      setRecommendations([]);
      setHasFilteredDuplicateRecommendations(false);
      setMarketIcpData(null);
      setMarketIcpError('');
      console.log('Loading recommendations and market ICP:', { analysis: insightsForRecs, market: requestMarket });

      const loadRecommendations = async () => {
        try {
          const result = await getRecommendations(insightsForRecs, null, requestMarket);
          if (!cancelled) {
            const evidence = normalizeInsights(insightsForRecs);
            const normalizedRecommendations = normalizeRecommendations(
              result,
              evidence.channelData || [],
              evidence.campaignData || [],
            );
            setRecommendations(normalizedRecommendations.recommendations);
            setHasFilteredDuplicateRecommendations(normalizedRecommendations.hasFilteredDuplicates);
          }
        } catch (error) {
          console.error('Recommendations load error:', error);
          if (!cancelled) {
            setRecommendations([]);
            setRecommendationError('Failed to generate recommendations');
          }
        } finally {
          if (!cancelled) setLoadingRecommendations(false);
        }
      };

      const loadMarketIcp = async () => {
        try {
          const result = await generateMarketIcpProfile(icpRequest);
          if (!cancelled && icpRequestVersion === marketIcpRequestVersionRef.current) {
            setMarketIcpData(validateMarketIcpResponse(result));
          }
        } catch (error) {
          console.error('Market ICP load error:', error);
          if (!cancelled && icpRequestVersion === marketIcpRequestVersionRef.current) {
            setMarketIcpError(error.message || 'ICP generation failed, please retry.');
          }
        } finally {
          if (!cancelled && icpRequestVersion === marketIcpRequestVersionRef.current) {
            setLoadingMarketIcp(false);
          }
        }
      };

      loadRecommendations();
      loadMarketIcp();
    };

    load();
    return () => {
      cancelled = true;
      if (icpRequestVersion === marketIcpRequestVersionRef.current) {
        marketIcpRequestVersionRef.current += 1;
      }
    };
  }, [
    activeStep,
    analysisRaw,
    location.state,
    recommendationsMarket,
    recommendationRetryCount,
    selectedMarketAnalysis,
  ]);

  const handleFileSelect = async (file) => {
    clearCurrentDataset();
    const requestId = activeDatasetRequestIdRef.current;
    setLoading(false);
    setUploadError('');
    setFileInvalid(false);
    setFileParsing(true);
    setSelectedFile(file);
    setRecommendations([]);
    setMarketIcpData(null);

    try {
      const content = await file.text();
      if (requestId !== activeDatasetRequestIdRef.current) return;
      const validation = parseInsightsCsv(content);
      if (validation.error) {
        clearCurrentDataset();
        setSelectedFile(file);
        setFileInvalid(true);
        setUploadError(validation.error);
        return;
      }

      setFileContent(content);
      // Save uploaded file in browser-local storage only (not Supabase/global state).
      localStorage.setItem(
        UPLOAD_STORAGE_KEY,
        JSON.stringify({
          name: file.name,
          size: file.size,
          type: file.type || 'text/csv',
          lastModified: file.lastModified || Date.now(),
          content,
        }),
      );
      localStorage.removeItem(ACTIVE_DATASET_REMOVED_KEY);
      onDatasetAvailabilityChange(true);
    } catch {
      if (requestId !== activeDatasetRequestIdRef.current) return;
      clearCurrentDataset();
      setUploadError('Could not read the selected file. Please try again.');
    } finally {
      if (requestId === activeDatasetRequestIdRef.current) setFileParsing(false);
    }
  };

  function clearCurrentDataset(notice = '') {
    activeDatasetRequestIdRef.current += 1;
    analysisRequestInFlightRef.current = false;
    setAnalysisRaw(null);
    setInsights(null);
    setSelectedFile(null);
    setFileContent('');
    setFileParsing(false);
    setSelectedDateRange(null);
    setDraftDateRange({ start: '', end: '' });
    setDatePickerOpen(false);
    setDateRangeError('');
    setExportError('');
    setUploadError('');
    setFileInvalid(false);
    setLoading(false);
    setLoadingRecommendations(false);
    setRecommendations([]);
    setRecommendationError('');
    setMarketIcpData(null);
    setMarketIcpError('');
    setLoadedRecommendationScopes({});
    setRecommendationStatusErrors({});
    setChatMessages([]);
    setChatInput('');
    setChatAskError(null);
    clearStoredUpload();
    clearStoredAnalysis();
    localStorage.setItem(ACTIVE_DATASET_REMOVED_KEY, '1');
    clearApiFingerprintCache();
    onDatasetAvailabilityChange(false, notice);
  }

  const handleClearFile = () => {
    const shouldRedirect = activeStep === 2 || activeStep === 3;
    clearCurrentDataset(shouldRedirect ? 'Dataset removed. Upload again to continue.' : '');
    if (shouldRedirect) navigate('/upload');
  };

  const handleAnalyze = async () => {
    if (loading || fileParsing || analysisRequestInFlightRef.current) return;

    if (!selectedMarket) {
      setUploadError('Please select a target market before analyzing.');
      return;
    }

    if (!selectedFile || selectedFile.size === 0 || !fileContent) {
      setUploadError('File is empty. Please upload again.');
      return;
    }

    const validation = parseInsightsCsv(fileContent);
    if (validation.error) {
      setFileInvalid(true);
      setUploadError(validation.error);
      return;
    }

    setUploadError('');
    setFileInvalid(false);
    analysisRequestInFlightRef.current = true;
    setLoading(true);
    const requestId = activeDatasetRequestIdRef.current;
    try {
      const result = await analyzeFile(selectedFile, { market: selectedMarket });
      if (requestId !== activeDatasetRequestIdRef.current) return;
      const analysisResult = {
        ...result,
        client_analysis_id: createAnalysisScopeId(),
        market: selectedMarket,
      };
      console.log('Analyze result (dashboard):', analysisResult);

      const normalizedInsights = normalizeInsights(analysisResult);
      setAnalysisRaw(analysisResult);
      setInsights(normalizedInsights);
      onDatasetAvailabilityChange(true);
      setSelectedDateRange(null);
      setDatePickerOpen(false);
      setDateRangeError('');
      setExportError('');
      setRecommendations([]);
      setRecommendationError('');
      setMarketIcpData(null);
      storeAnalysis(analysisResult); // local cache
      const historyEntry = {
        ...makeHistoryEntry(analysisResult, normalizedInsights, selectedMarket),
        saving: Boolean(isSupabaseConfigured),
      };
      setAnalysisHistory(saveHistoryEntry(historyEntry));

      // Save to Supabase (source of truth)
      if (isSupabaseConfigured) {
        try {
          await persistAnalysisEntry(historyEntry, {
            userId: USER_ID,
            fileName: selectedFile?.name || null,
            summary: analysisResult?.summary ?? null,
            insights: analysisResult?.insights ?? analysisResult?.kpis ?? null,
            recommendations: analysisResult?.recommendations ?? null,
            rawResponse: analysisResult,
          });
        } catch (dbError) {
          console.error('Failed to save analysis to Supabase:', dbError);
          setUploadError(dbError.message || 'Failed to save analysis.');
        }
      } else {
        await persistAnalysisEntry(historyEntry, {});
        console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
      }

      // URL-based navigation (not state-only)
      navigate('/results');
    } catch (error) {
      if (requestId !== activeDatasetRequestIdRef.current) return;
      console.error('Analyze flow error:', error);
      const raw = String(error?.message || '');
      const lower = raw.toLowerCase();
      if (lower.includes('missing required columns') || lower.includes('missing columns')) {
        setFileInvalid(true);
        setUploadError(
          'This file is not a marketing file. It is missing: date, campaign, channel, spend, revenue, clicks, conversions, impressions. Please download the Sample CSV and try again.',
        );
      } else if (!navigator.onLine || lower.includes('network error') || lower.includes('failed to fetch')) {
        // File is fine; network failed. Keep file "Ready to analyze" so user can retry.
        setFileInvalid(false);
        setUploadError('No internet connection. Please check your connection and try again.');
      } else {
        // AI/server error - keep file valid so user can retry.
        setFileInvalid(false);
        setUploadError(raw || 'Something went wrong while analyzing your data. Please try again.');
      }
    } finally {
      if (requestId === activeDatasetRequestIdRef.current) {
        analysisRequestInFlightRef.current = false;
        setLoading(false);
      }
    }
  };

  const handleUseSampleData = async () => {
    if (loading || analysisRequestInFlightRef.current) return;

    if (!selectedMarket) {
      setUploadError('Please select a target market before loading sample data.');
      return;
    }

    setUploadError('');
    analysisRequestInFlightRef.current = true;
    setLoading(true);
    const requestId = activeDatasetRequestIdRef.current;
    try {
      const result = await getSampleInsights({ market: selectedMarket });
      if (requestId !== activeDatasetRequestIdRef.current) return;
      const sampleResult = {
        ...result,
        client_analysis_id: createAnalysisScopeId(),
        market: selectedMarket,
      };
      console.log('Sample insights result:', sampleResult);
      const normalizedInsights = normalizeInsights(sampleResult);

      setAnalysisRaw(sampleResult);
      setInsights(normalizedInsights);
      onDatasetAvailabilityChange(true);
      setSelectedDateRange(null);
      setDatePickerOpen(false);
      setDateRangeError('');
      setExportError('');
      setRecommendations([]);
      setRecommendationError('');
      setMarketIcpData(null);
      storeAnalysis(sampleResult); // local cache
      const historyEntry = {
        ...makeHistoryEntry(sampleResult, normalizedInsights, selectedMarket),
        saving: Boolean(isSupabaseConfigured),
      };
      setAnalysisHistory(saveHistoryEntry(historyEntry));

      if (isSupabaseConfigured) {
        try {
          await persistAnalysisEntry(historyEntry, {
            userId: USER_ID,
            fileName: 'sample-data.csv',
            summary: sampleResult?.summary ?? null,
            insights: sampleResult?.insights ?? sampleResult?.kpis ?? null,
            recommendations: sampleResult?.recommendations ?? null,
            rawResponse: sampleResult,
          });
        } catch (dbError) {
          console.error('Failed to save sample analysis to Supabase:', dbError);
          setUploadError(dbError.message || 'Failed to save analysis.');
        }
      } else {
        await persistAnalysisEntry(historyEntry, {});
        console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
      }

      navigate('/results');
    } catch (error) {
      if (requestId !== activeDatasetRequestIdRef.current) return;
      console.error('Sample data error:', error);
      setUploadError(error.message || 'Failed to load sample insights.');
    } finally {
      if (requestId === activeDatasetRequestIdRef.current) {
        analysisRequestInFlightRef.current = false;
        setLoading(false);
      }
    }
  };

  const handleStepChange = (stepId) => {
    if (stepId === 1) navigate('/');
    if (stepId === 2) {
      if (hasAnalysis || isValidAnalysis(getStoredAnalysis())) navigate('/results');
    }
    if (stepId === 3) {
      if (hasAnalysis || isValidAnalysis(getStoredAnalysis())) navigate('/recommendations');
    }
  };

  const handleStartOver = () => {
    const notice = activeStep === 2 || activeStep === 3
      ? 'Dataset removed. Upload again to continue.'
      : '';
    clearCurrentDataset(notice);
    setSelectedMarket(null);
    Object.keys(localStorage)
      .filter(
        (key) =>
          key === 'appliedRecommendations:demo-user' ||
          key.startsWith('appliedRecommendations:demo-user:'),
      )
      .forEach((key) => localStorage.removeItem(key));
    navigate('/');
  };

  const displayInsights = insights || normalizeInsights({});
  const displayRecommendations = recommendations;
  const analysisScope = selectedMarketAnalysis ? getAnalysisScope(selectedMarketAnalysis) : '';
  const savedRecommendationHistoryEntry = analysisHistory.find(
    (entry) => entry.id === analysisScope && entry.recommendationsSavedAt,
  );
  const selectedMarketInsights = currentAnalysisMatchesMarket
    ? displayInsights
    : savedMarketAnalysis
      ? normalizeInsights(savedMarketAnalysis.analysis)
      : normalizeInsights({});
  const selectedMarketKeyRef = useRef(selectedMarketKey);
  useEffect(() => {
    if (selectedMarketKeyRef.current === selectedMarketKey) return;
    selectedMarketKeyRef.current = selectedMarketKey;
    setSelectedDateRange(null);
    setDraftDateRange({ start: '', end: '' });
    setDateRangeError('');
  }, [selectedMarketKey]);
  const simulatorInsights = !hasAnalysis
    ? null
    : currentAnalysisMatchesMarket
      ? displayInsights
      : savedMarketAnalysis
        ? selectedMarketInsights
        : null;
  const simulatorData = simulatorInsights
    ? {
        spend: simulatorInsights.kpis?.totalSpend,
        revenue: simulatorInsights.kpis?.totalRevenue,
        roi: simulatorInsights.kpis?.roi,
        scope: currentAnalysisMatchesMarket ? analysisScope : savedMarketAnalysis?.id,
      }
    : null;
  const loadingRecommendationStatuses =
    activeStep === 3 &&
    hasAnalysis &&
    !loadedRecommendationScopes[analysisScope];
  useEffect(() => {
    if (
      activeStep !== 3 ||
      !hasAnalysis ||
      !analysisScope ||
      loadedRecommendationScopes[analysisScope]
    ) return undefined;

    let cancelled = false;
    getRecommendationStatuses(analysisScope, USER_ID)
      .then((response) => {
        if (!cancelled) {
          setRecommendationStatusErrors((previous) => {
            const next = { ...previous };
            delete next[analysisScope];
            return next;
          });
          onRecommendationStatusesLoaded(
            analysisScope,
            response?.statuses && typeof response.statuses === 'object'
              ? response.statuses
              : {},
          );
          setLoadedRecommendationScopes((previous) => ({
            ...previous,
            [analysisScope]: true,
          }));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setRecommendationStatusErrors((previous) => ({
            ...previous,
            [analysisScope]:
              error.message || 'Could not load saved recommendation decisions.',
          }));
          setLoadedRecommendationScopes((previous) => ({
            ...previous,
            [analysisScope]: true,
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeStep,
    analysisScope,
    hasAnalysis,
    loadedRecommendationScopes,
    onRecommendationStatusesLoaded,
  ]);

  const parsedCsv = useMemo(() => parseInsightsCsv(fileContent), [fileContent]);
  const hasCsvContent = Boolean(fileContent.trim());
  const useCsvData =
    currentAnalysisMatchesMarket &&
    hasCsvContent &&
    !parsedCsv.error &&
    parsedCsv.rows.length > 0;
  const availableDates = useMemo(() => {
    const sourceDates = useCsvData
      ? parsedCsv.rows.map((row) => row.date)
      : selectedMarketInsights.weeklyTrend.map((point) => point.date);
    return [...new Set(sourceDates.map(normalizeDateValue).filter(Boolean))].sort();
  }, [parsedCsv.rows, selectedMarketInsights.weeklyTrend, useCsvData]);
  const defaultDateRange = useMemo(
    () => ({
      start: availableDates[0] ?? '',
      end: availableDates[availableDates.length - 1] ?? '',
    }),
    [availableDates],
  );
  const activeDateRange = selectedDateRange ?? defaultDateRange;
  const rangeLabel = formatDateRangeLabel(activeDateRange);
  const isFullDateRange =
    (!activeDateRange.start && !activeDateRange.end) ||
    (activeDateRange.start === defaultDateRange.start &&
      activeDateRange.end === defaultDateRange.end);
  const filteredCsvRows = useMemo(
    () => filterByDateRange(parsedCsv.rows, activeDateRange),
    [activeDateRange, parsedCsv.rows],
  );
  const aggregatedCsvInsights = useMemo(
    () => aggregateInsightsCsvRows(filteredCsvRows),
    [filteredCsvRows],
  );
  const filteredTrend = useCsvData
    ? aggregatedCsvInsights.weeklyTrend
    : filterByDateRange(selectedMarketInsights.weeklyTrend, activeDateRange);
  const filteredCampaignData = useCsvData
    ? aggregatedCsvInsights.campaignData
    : isFullDateRange
      ? selectedMarketInsights.campaignData
      : [];
  const filteredChannelData = useCsvData
    ? aggregatedCsvInsights.channelData
    : isFullDateRange
      ? selectedMarketInsights.channelData
      : [];
  const filteredKpis = useCsvData
    ? aggregatedCsvInsights.kpis
    : summarizeTrend(filteredTrend, isFullDateRange ? selectedMarketInsights.kpis : null);
  const comparisonDeltas = getPeriodComparisons(filteredTrend);
  const channelEmptyMessage =
    !useCsvData && !isFullDateRange
      ? 'Channel-level data is not available for this selected date range.'
      : 'No channel revenue data is available for this analysis.';
  const isInsightsHeader = activeStep === 2;
  const isUploadHeader = activeStep === 1;
  const isRecommendationsHeader = activeStep === 3 && hasAnalysis;

  const openDatePicker = () => {
    setDraftDateRange(activeDateRange);
    setDateRangeError('');
    setDatePickerOpen(true);
  };

  const applyDateRange = () => {
    if (!draftDateRange.start || !draftDateRange.end) {
      setDateRangeError('Choose both a start date and an end date.');
      return;
    }
    if (draftDateRange.start > draftDateRange.end) {
      setDateRangeError('The start date must be on or before the end date.');
      return;
    }
    if (hasCsvContent && parsedCsv.error) {
      setDateRangeError(parsedCsv.error);
      return;
    }

    const matchingRows = hasCsvContent
      ? filterByDateRange(parsedCsv.rows, draftDateRange)
      : filterByDateRange(displayInsights.weeklyTrend, draftDateRange);
    if (matchingRows.length === 0) {
      const selectedLabel = formatDateRangeLabel(draftDateRange);
      const message = hasCsvContent
        ? `No rows in your CSV match ${selectedLabel}. Choose a range that includes dates in your uploaded file.`
        : defaultDateRange.start
          ? `No analysis data was found for ${selectedLabel}. Choose dates within ${formatDateRangeLabel(defaultDateRange)}.`
          : 'This analysis does not contain dated records to filter.';
      setDateRangeError(message);
      return;
    }

    setSelectedDateRange(draftDateRange);
    setDateRangeError('');
    setExportError('');
    setDatePickerOpen(false);
  };

  const exportInsights = () => {
    setDatePickerOpen(false);
    setExportError('');
    if (hasCsvContent && parsedCsv.error) {
      setExportError(parsedCsv.error);
      return;
    }

    let headers;
    let rows;
    if (hasCsvContent) {
      headers = parsedCsv.headers;
      const dateHeader = headers.find(
        (header) => String(header).replace(/[^a-z0-9]/gi, '').toLowerCase() === 'date',
      );
      rows = filterByDateRange(parsedCsv.rows, activeDateRange).map((row) => ({
        ...row.raw,
        [dateHeader]: formatCsvDateAsText(row.date),
      }));
    } else {
      headers = [
        'Record Type',
        'Date',
        'Channel',
        'Spend',
        'Revenue',
        'Clicks',
        'Impressions',
        'Conversions',
        'ROI',
        'CTR',
      ];
      rows = [
        ...filteredTrend.map((row) => ({
          'Record Type': 'Daily',
          Date: formatCsvDateAsText(row.date),
          Spend: row.spend,
          Revenue: row.revenue,
          Clicks: row.clicks,
          Impressions: row.impressions,
          Conversions: row.conversions,
        })),
        ...filteredChannelData.map((row) => ({
          'Record Type': 'Channel',
          Channel: row.channel,
          Spend: row.spend,
          Revenue: row.revenue,
          Clicks: row.clicks,
          Impressions: row.impressions,
          Conversions: row.conversions,
          ROI: row.roi,
        })),
      ];
      if (rows.length === 0 && Object.values(filteredKpis).some(Number.isFinite)) {
        rows.push({
          'Record Type': 'Summary',
          Spend: filteredKpis.totalSpend,
          Revenue: filteredKpis.totalRevenue,
          Conversions: filteredKpis.conversions,
          Clicks: filteredKpis.clicks,
          Impressions: filteredKpis.impressions,
          ROI: filteredKpis.roi,
          CTR: filteredKpis.ctr,
        });
      }
    }

    if (rows.length === 0) {
      setExportError(
        hasCsvContent
          ? `No CSV rows are available for ${rangeLabel || 'the selected date range'}.`
          : 'There is no insight data available to export for this date range.',
      );
      return;
    }

    try {
      const blob = new Blob([toCsvString(rows, headers)], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      const fileRange = activeDateRange.start
        ? `-${activeDateRange.start}-to-${activeDateRange.end}`
        : '';
      link.href = url;
      link.download = `marketing-insights${fileRange}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error('Insights export failed:', error);
      setExportError('Could not export insights. Please try again.');
    }
  };

  const formatHistoryDate = (value) => {
    if (!value) return 'Unknown date';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString();
  };

  const formatHistoryDateCompact = (value) => {
    if (!value) return 'Unknown date';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatRoi = (value) => {
    const n = Number(value);
    if (!hasNumericValue(value)) return 'N/A';
    return `${n.toFixed(2)}%`;
  };

  const exportHistoryCsv = (entries = analysisHistory) => {
    setExportError('');
    if (entries.length === 0) {
      setExportError('There are no saved analyses to export.');
      return;
    }

    const headers = [
      'Market',
      'Dataset',
      'Saved At',
      'Spend',
      'Revenue',
      'ROI',
      'Conversions',
      'Top Channel',
      'Approved Recommendations',
      'Pending Review',
      'Rejected Recommendations',
      'Later',
    ];
    const rows = entries.map((entry) => {
      const normalized = normalizeInsights(entry.analysis);
      const topChannel = normalized.bestChannel ||
        [...normalized.channelData].sort((a, b) => (b.revenue ?? -Infinity) - (a.revenue ?? -Infinity))[0]?.channel;
      const decisions = getDecisionCounts(entry);
      return {
        Market: getMarketKey(entry.market || entry.analysis?.market),
        Dataset: entry.fileName || 'Uploaded data',
        'Saved At': formatHistoryDate(entry.createdAt),
        Spend: normalized.kpis.totalSpend,
        Revenue: normalized.kpis.totalRevenue,
        ROI: normalized.kpis.roi,
        Conversions: normalized.kpis.conversions,
        'Top Channel': topChannel || '',
        'Approved Recommendations': decisions?.approved ?? '',
        'Pending Review': decisions?.pending ?? '',
        'Rejected Recommendations': decisions?.rejected ?? '',
        Later: decisions?.later ?? '',
      };
    });

    try {
      const blob = new Blob([toCsvString(rows, headers)], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      const baseName = entries.length === 1
        ? String(entries[0].fileName || 'analysis').replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]+/gi, '-')
        : 'analysis-history';
      link.href = url;
      link.download = `${baseName}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error('Analysis history export failed:', error);
      setExportError('Could not export analysis history. Please try again.');
    }
  };

  const handleReopenAnalysis = (entry, destination = '/results') => {
    const analysis = entry?.analysis;
    if (!isValidAnalysis(analysis)) return;
    const normalized = normalizeInsights(analysis);
    setAnalysisRaw(analysis);
    setInsights(normalized);
    setSelectedMarket(entry?.market || analysis?.market || null);
    setSelectedDateRange(null);
    setDatePickerOpen(false);
    setDateRangeError('');
    setExportError('');
    setRecommendations([]);
    setMarketIcpData(null);
    const restoredChatMessages = Array.isArray(entry.chatMessages) ? entry.chatMessages : [];
    const lastChatError = restoredChatMessages.filter((message) => message.isError).slice(-1)[0];
    setChatMessages(restoredChatMessages.filter((message) => !message.isError));
    setChatAskError(lastChatError ? {
      question: lastChatError.retryQuestion || '',
      analysis: lastChatError.retryAnalysis,
      error: String(lastChatError.content || 'Something went wrong, please retry'),
    } : null);
    storeAnalysis(analysis);
    onDatasetAvailabilityChange(true);
    setHistoryOpen(false);
    navigate(destination);
  };

  const handleDeleteAnalysis = async () => {
    const entry = analysisToDelete;
    const analysisId = String(entry?.persistedId || entry?.id || '');
    if (!entry || !analysisId) return;

    setAnalysisToDelete(null);
    setDeleteToast(null);
    setDeletingAnalysisIds((previous) => ({ ...previous, [analysisId]: true }));

    try {
      if (entry.persisted) await deleteAnalysis(analysisId, USER_ID);

      const deletedScope = isValidAnalysis(entry.analysis)
        ? getAnalysisScope(entry.analysis)
        : null;
      const matchesDeletedAnalysis = (candidate) =>
        String(candidate?.persistedId || candidate?.id || '') === analysisId ||
        Boolean(
          deletedScope &&
          isValidAnalysis(candidate?.analysis) &&
          getAnalysisScope(candidate.analysis) === deletedScope,
        );
      const deletedIds = new Set([
        analysisId,
        ...analysisHistory.filter(matchesDeletedAnalysis).map((candidate) => String(candidate.id)),
      ]);
      const remainingHistory = analysisHistory.filter(
        (candidate) => !matchesDeletedAnalysis(candidate),
      );
      const remainingStoredHistory = getStoredHistory().filter(
        (candidate) => !matchesDeletedAnalysis(candidate),
      );

      setAnalysisHistory(remainingHistory);
      setCompareIds((previous) => previous.filter((id) => !deletedIds.has(String(id))));
      localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(remainingStoredHistory));

      const activeScope = isValidAnalysis(analysisRaw) ? getAnalysisScope(analysisRaw) : null;
      const deletingActiveAnalysis =
        String(analysisRaw?.id || '') === analysisId ||
        Boolean(deletedScope && activeScope === deletedScope);

      if (deletingActiveAnalysis) {
        const shouldRedirect = activeStep === 2 || activeStep === 3;
        clearCurrentDataset(shouldRedirect ? 'Dataset removed. Upload again to continue.' : '');
        if (shouldRedirect) navigate('/upload');
        else if (location.pathname !== '/history') navigate('/history');
      }

      setDeleteToast({
        type: 'success',
        message: entry.persisted ? 'Analysis deleted' : 'Local analysis removed',
      });
    } catch (error) {
      console.error('Could not delete saved analysis:', error);
      setDeleteToast({ type: 'error', message: 'Delete failed, please retry' });
    } finally {
      setDeletingAnalysisIds((previous) => {
        const next = { ...previous };
        delete next[analysisId];
        return next;
      });
    }
  };

  const [compareError, setCompareError] = useState('');

  const toggleCompare = (id) => {
    setCompareIds((prev) => {
      const selectedId = String(id);
      if (prev.some((value) => String(value) === selectedId)) {
        setCompareError('');
        return prev.filter((value) => String(value) !== selectedId);
      }
      if (prev.length >= MAX_COMPARISON_ANALYSES) {
        setCompareError(MAX_SELECTION_MESSAGE);
        return prev;
      }

      const candidate = analysisHistory.find((entry) => String(entry.id) === selectedId);
      const candidateFingerprint = getAnalysisDatasetFingerprint(candidate);
      const duplicate = candidateFingerprint && prev
        .map((selected) => analysisHistory.find((entry) => String(entry.id) === String(selected)))
        .find((entry) => entry && getAnalysisDatasetFingerprint(entry) === candidateFingerprint);
      if (duplicate) {
        setCompareError(DUPLICATE_SELECTION_MESSAGE);
        return prev;
      }

      setCompareError('');
      return [...prev, selectedId];
    });
  };

  const selectedHistoryItems = compareIds
    .map((id) => analysisHistory.find((item) => String(item.id) === String(id)))
    .filter(Boolean);
  const duplicateHashGroups = (() => {
    const map = new Map();
    selectedHistoryItems.forEach((item) => {
      const hash = getAnalysisDatasetFingerprint(item);
      if (!hash) return;
      if (!map.has(hash)) map.set(hash, []);
      map.get(hash).push(item);
    });
    return map;
  })();
  const hasDuplicateSelection = Array.from(duplicateHashGroups.values()).some((g) => g.length > 1);
  const duplicateIds = new Set();
  const duplicateOfById = new Map();
  duplicateHashGroups.forEach((group) => {
    if (group.length > 1) {
      const [first, ...rest] = group;
      rest.forEach((item) => {
        duplicateIds.add(String(item.id));
        duplicateOfById.set(String(item.id), first.fileName || 'selected analysis');
      });
    }
  });
  const overlapWarning = (() => {
    if (hasDuplicateSelection || selectedHistoryItems.length < 2) return '';
    for (let i = 0; i < selectedHistoryItems.length; i++) {
      for (let j = i + 1; j < selectedHistoryItems.length; j++) {
        const a = selectedHistoryItems[i];
        const b = selectedHistoryItems[j];
        const ha = getAnalysisDatasetFingerprint(a);
        const hb = getAnalysisDatasetFingerprint(b);
        if (ha && hb && ha === hb) continue;
        const ratio = getOverlapRatio(a.analysis, b.analysis);
        if (ratio >= 0.8) {
          return `These files share ${Math.round(ratio * 100)}% same data - Results may overlap`;
        }
      }
    }
    return '';
  })();

  const compareSelectedAnalyses = () => {
    if (compareIds.length < 2) return;
    if (hasDuplicateSelection) {
      setCompareError(DUPLICATE_SELECTION_MESSAGE);
      return;
    }
    setCompareError('');
    navigate('/market-comparison', { state: { historyComparisonIds: compareIds } });
  };

  const sortedHistory = [...analysisHistory].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
  );
  const marketHistory = Object.keys(MARKET_INFO).map((market) => {
    const entry = sortedHistory.find(
      (item) => getMarketKey(item.market || item.analysis?.market) === market,
    );
    const normalized = entry ? normalizeInsights(entry.analysis) : null;
    const topChannel = normalized?.bestChannel ||
      [...(normalized?.channelData || [])].sort((a, b) => (b.revenue ?? -Infinity) - (a.revenue ?? -Infinity))[0]?.channel;
    const topChannelData = normalized?.channelData.find((channel) => channel.channel === topChannel);
    return { market, entry, normalized, topChannel, topChannelRoi: topChannelData?.roi };
  });
  const comparisonAnalyses = sortedHistory.map((entry) => ({
    ...entry,
    market: getMarketKey(entry.market || entry.analysis?.market),
    normalized: normalizeInsights(entry.analysis),
  }));
  const historyComparisonAnalyses = Array.isArray(location.state?.historyComparisonIds)
    ? location.state.historyComparisonIds
        .map((id) => comparisonAnalyses.find((entry) =>
          String(entry.id) === String(id) ||
          entry.mergedIds?.some((mergedId) => String(mergedId) === String(id)),
        ))
        .filter(Boolean)
    : null;
  const currentAnalysisScope = getAnalysisScope(analysisRaw);

  const getDecisionCounts = (entry) => {
    const scope = getAnalysisScope(entry.analysis);
    const statuses =
      entry.recommendationStatuses ||
      entry.recommendation_statuses ||
      entry.analysis?.recommendation_statuses ||
      (scope && scope === currentAnalysisScope ? recommendationStatusesByScope[scope] : null);
    if (!statuses || typeof statuses !== 'object' || Array.isArray(statuses)) return null;

    const values = Object.values(statuses).map((value) =>
      String(value?.status ?? value).toLowerCase(),
    );
    if (values.length === 0) return null;
    const approved = values.filter((value) => value === 'approved' || value === 'approve').length;
    const rejected = values.filter((value) => value === 'rejected' || value === 'reject').length;
    const later = values.filter((value) => value === 'later' || value === 'review').length;
    const total = Array.isArray(entry.analysis?.recommendations)
      ? entry.analysis.recommendations.length
      : null;
    const pending = total === null ? null : Math.max(0, total - approved - rejected - later);
    return { approved, rejected, later, pending };
  };


  useEffect(() => {
    if (!sidebarAction?.type) return;
    if (sidebarAction.type === 'history') {
      setHistoryOpen(true);
      setTimeout(() => historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } else if (sidebarAction.type === 'ask-ai') {
      setChatOpen(true);
      setTimeout(() => askAiRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } else if (sidebarAction.type === 'export') {
      if (activeStep === 3) {
        document.getElementById('recommendations-export-btn')?.click();
      } else {
        handleExportInsights();
      }
    }
    onSidebarActionHandled();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sidebarAction?.nonce]);
  return (
    <main className={`mx-auto flex w-full max-w-[1320px] flex-col gap-4 px-1.5 ${activeStep === 4 || activeStep === 5 ? 'pt-5 pr-[21px] pb-1' : 'py-10 pr-[21px]'}`}>
      {activeStep === 1 && (
        <>
          <div className="fade-in ml-[30px]">
            <h1 className="text-[32px] leading-[1.15] font-normal tracking-[-0.02em] text-[#1C1C1C]" style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
              Configure Market &amp; Campaign Dataset
            </h1>
            <p className="mt-1 max-w-3xl text-[13px] leading-6 text-[#555650]">
              Select a Maison Allélique target market and upload or choose a synthetic dataset to begin intelligence analysis.
            </p>
            {uploadNotice && (
              <p role="status" className="mt-2 text-[12px] font-medium text-[#8A5A24]">
                {uploadNotice}
              </p>
            )}
          </div>

          <section className="fade-in mt-3.5 rounded-xl border border-[#E8E5DF] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-[#B9975B]">01 • SELECT TARGET MARKET</p>
            <p className="mt-1 text-xs text-[#666862]">Review positioning and specific luxury audience dynamics</p>

            <div className="mt-4 grid gap-3.5 md:grid-cols-2 xl:grid-cols-4">
              {[
                { value: 'China', desc: 'Ultra-luxury gifting, Xiaohongshu & Tmall Luxury Pavilion, Tier-1 cities focus' },
                { value: 'United Kingdom (London)', desc: 'Exclusive boutique, Harrods, high-net-worth VIP clienteling' },
                { value: 'Chile', desc: 'Emerging luxury niche, private tastings, Santiago exclusive retail' },
                { value: 'United States', desc: 'Multi-city flagship, luxury ecommerce, independent boutique partners' },
              ].map((market) => {
                const active = selectedMarket === market.value;
                return (
                  <button
                    key={market.value}
                    type="button"
                    aria-label={`Select ${market.value} market`}
                    aria-pressed={active}
                    onClick={() => setSelectedMarket(market.value)}
                    className={`min-h-[84px] rounded-lg border px-3 py-2.5 text-left transition-all duration-200 ${
                      active
                        ? 'border-[#7FA98C] bg-[#F3F8F5] shadow-[0_0_0_1px_rgba(127,169,140,0.25)]'
                        : 'border-[#E8E5DF] bg-white hover:border-[#D8D4CD]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <MarketFlag market={market.value} className="h-[18px] w-[27px]" />
                      <p className="min-w-0 truncate text-[12px] font-semibold leading-4 text-[#202522]">
                        {market.value}
                      </p>
                      {active && (
                        <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-[#806B3E]">
                          <span className="text-[#806B3E]">✓</span>
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[10px] leading-[1.45] text-[#555650]">{market.desc}</p>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {historyOpen && (
        <section ref={historyRef} id="history-section" className="fade-in rounded-2xl border border-[#E8E5DF] bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.16em] text-[#B9975B]">ANALYSIS HISTORY</p>
              <h3 className="mt-1 text-lg font-semibold text-[#1C1C1C]">Previous analyses</h3>
              <p className="mt-1 text-sm text-[#7B7F86]">Reopen a past analysis or select two to compare KPIs.</p>
            </div>
            {compareIds.length > 0 && (
              <button type="button" className="inline-flex h-9 items-center rounded-lg border border-[#DAD7D1] bg-white px-3 text-xs font-medium text-[#3A3A3A]" onClick={() => setCompareIds([])}>
                Clear compare ({compareIds.length})
              </button>
            )}
          </div>

          {analysisHistory.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#DAD7D1] bg-[#FAF9F6] px-4 py-4 text-sm text-[#7B7F86]">
              No saved analyses yet. Run an analysis and it will appear here automatically.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E8E5DF] text-xs uppercase tracking-[0.06em] text-[#8A8F96]">
                    <th className="px-2 py-2">Market</th>
                    <th className="px-2 py-2">File</th>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">ROI</th>
                    <th className="px-2 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {analysisHistory.map((item) => {
                    const selectedForCompare = compareIds.some((id) => String(id) === String(item.id));
                    const isDeleting = Boolean(deletingAnalysisIds[String(item.id)]);
                    return (
                      <tr key={item.id} className="border-b border-[#EFEEEA] align-middle">
                        <td className="px-2 py-3 text-[#2B2B2B]">{item.market || 'Unknown'}</td>
                        <td className="px-2 py-3 text-[#2B2B2B]">{item.fileName || 'Uploaded data'}</td>
                        <td className="px-2 py-3 text-[#7B7F86]">{formatHistoryDate(item.createdAt)}</td>
                        <td className="px-2 py-3 font-medium text-[#2B2B2B]">{formatRoi(item.roi)}</td>
                        <td className="px-2 py-3">
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => handleReopenAnalysis(item)} className="rounded-lg border border-[#CFE0D6] bg-[#F3F8F5] px-2.5 py-1.5 text-xs font-semibold text-[#1E3A2F] hover:bg-[#EAF2EC]">Reopen</button>
                            <button type="button"                             onClick={() => toggleCompare(String(item.id))} disabled={!selectedForCompare && compareIds.length >= MAX_COMPARISON_ANALYSES} className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${selectedForCompare ? 'border-[#1E3A2F] bg-[#1E3A2F] text-white' : 'border-[#DAD7D1] bg-white text-[#3A3A3A] hover:bg-[#FAF9F6]'} disabled:cursor-not-allowed disabled:opacity-50`}>{selectedForCompare ? 'Selected' : 'Compare'}</button>
                            <button
                              type="button"
                              aria-label={isDeleting ? `Deleting analysis ${item.fileName || 'Uploaded data'}` : `Delete analysis ${item.fileName || 'Uploaded data'}`}
                              title={isDeleting ? 'Deleting...' : 'Delete analysis'}
                              disabled={isDeleting}
                              onClick={() => setAnalysisToDelete(item)}
                              className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-[#E8C9C5] bg-[#FFF2F1] px-2.5 py-1.5 text-xs font-semibold text-[#A34A43] hover:bg-[#F9E6E3] disabled:cursor-not-allowed disabled:opacity-70"
                            >
                              {isDeleting ? 'Deleting...' : <Trash2 size={14} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

        </section>
      )}

      {activeStep === 1 && (
        <div className="fade-in">
          <UploadSection
            selectedFile={selectedFile}
            error={uploadError}
            fileInvalid={fileInvalid}
            onFileSelect={handleFileSelect}
            onClear={handleClearFile}
            onAnalyze={handleAnalyze}
            onError={(msg) => {
              if (msg) {
                clearCurrentDataset();
                setFileInvalid(true);
                setUploadError(msg);
              } else {
                setUploadError('');
                setFileInvalid(false);
              }
            }}
            loading={loading}
            fileParsing={fileParsing}
            marketSelected={Boolean(selectedMarket)}
            onUseSampleData={handleUseSampleData}
          />

          <div className="mx-auto mt-6 w-full max-w-[600px] border-t border-border pt-5">
            <p className="text-sm text-muted">
              {loading
                ? 'Analyzing your data. This may take a moment...'
                : fileParsing
                  ? 'Validating your uploaded CSV...'
                : selectedFile
                  ? 'File is ready. You can continue to insights.'
                  : 'No file selected. Upload a CSV to continue.'}
            </p>
          </div>
        </div>
      )}

      {activeStep === 2 && (
        <div className="fade-in ml-[30px] flex flex-col gap-4">
          {restoring ? (
            <div className="card p-10 text-center text-sm text-muted">Loading analysis...</div>
          ) : !hasAnalysis ? (
            <div className="card mx-auto flex w-full max-w-xl flex-col items-center gap-4 p-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Sparkles size={28} />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-text">Please upload a file first</h2>
                <p className="text-sm text-muted">We need your marketing data before we can show insights.</p>
              </div>
              <button type="button" className="btn-primary" onClick={() => navigate('/')}>
                <ArrowLeft size={18} />
                Back to Upload
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-start gap-3 lg:flex-row lg:justify-between">
                <div className="min-w-0 lg:flex-1">
                  <h1 className="text-[32px] leading-[1.15] font-normal tracking-[-0.02em] text-[#1C1C1C]" style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                    Performance Insights — {selectedMarket}
                  </h1>
                  <p className="mt-1 text-[13px] leading-5 text-[#555650]">
                    Calculated campaign metrics and interactive intelligence for{' '}
                    <span className="font-medium text-[#383B37]">
                      {analysisRaw?.file_name || analysisRaw?.filename || selectedFile?.name || 'Uploaded data'}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[12px] font-medium text-[#30332F] shadow-[0_1px_2px_rgba(28,36,32,0.04)] transition-colors hover:bg-[#F8F7F4]"
                    onClick={() => navigate('/')}
                  >
                    <ArrowLeft size={15} />
                    Back to Setup
                  </button>
                  {!chatOpen && (
                    <button
                      type="button"
                      aria-label="Ask AMIA chat closed. Open chat"
                      aria-expanded={false}
                      aria-controls="ask-amia-panel"
                      onClick={() => setChatOpen(true)}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#123B30] px-3.5 text-[12px] font-medium text-white shadow-sm transition-colors hover:bg-[#1B4D3E]"
                    >
                      <Sparkles size={15} className="text-[#D5BE8A]" />
                      Ask AMIA
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] text-[#EEF4F0]">
                        Chat Closed · Open
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <KpiCards kpis={filteredKpis} comparisons={comparisonDeltas} />

              <div className={`grid min-w-0 items-stretch gap-3.5 ${chatOpen ? 'xl:grid-cols-[minmax(0,356px)_minmax(0,1fr)]' : 'grid-cols-1'}`}>
                <ChartsSection
                  channelData={filteredChannelData}
                  campaignData={filteredCampaignData}
                  channelEmptyMessage={channelEmptyMessage}
                  compact={chatOpen}
                />

                {chatOpen && (
                  <section
                    ref={askAiRef}
                    id="ask-amia-panel"
                    aria-label={`Ask AMIA about ${selectedMarket} campaign performance`}
                    className="card flex h-[420px] min-h-[420px] min-w-0 flex-col overflow-hidden rounded-xl"
                  >
                    <div className="flex min-h-[43px] items-center justify-between gap-2 border-b border-[#ECEAE5] px-3.5 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Sparkles size={16} className="shrink-0 text-[#B9975B]" />
                        <h2 className="truncate text-[13px] font-medium text-[#1C1C1C]">
                          Ask AMIA — Interactive Marketing Intelligence ({selectedMarket} Market)
                        </h2>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[9px] font-medium ${
                            aiHealthStatus === 'available'
                              ? 'border-[#D5E5D9] bg-[#F1F7F2] text-[#315D4A]'
                              : aiHealthStatus === 'checking'
                                ? 'border-[#E6E2D9] bg-[#F8F7F4] text-[#686D67]'
                                : 'border-[#F0D8D5] bg-[#FCF2F1] text-[#A33D36]'
                          }`}
                        >
                          {aiHealthStatus === 'checking'
                            ? 'Checking AI...'
                            : aiHealthStatus === 'available'
                              ? 'AI connected'
                              : 'AI unavailable'}
                        </span>
                        <button
                          type="button"
                          aria-label="Close AMIA chat"
                          aria-expanded={true}
                          aria-controls="ask-amia-panel"
                          onClick={() => setChatOpen(false)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#777B75] transition-colors hover:bg-[#F2F1ED] hover:text-[#1C1C1C]"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#FDFCFA] px-3.5 py-3">
                      {visibleChatMessages.length === 0 && !chatLoading && !chatAskError && (
                        <div className="rounded-lg border border-dashed border-[#E3E0D9] bg-white px-3.5 py-3 text-[12px] leading-5 text-[#686D67]">
                          {hasSelectedMarketAnalysis
                            ? `Ask AMIA about this analysis for ${selectedMarket}. Answers use the figures in your uploaded campaign data.`
                            : `No saved analysis is available for ${selectedMarket}. Select a market with an analysis to use Ask AMIA.`}
                        </div>
                      )}

                      {visibleChatMessages.map((msg, index) => (
                        <div
                          key={`${msg.role}-${index}`}
                          className={`max-w-[96%] rounded-lg px-3 py-2.5 text-[11px] leading-[1.55] ${
                            msg.role === 'user'
                              ? 'ml-auto bg-[#E4EEE8] text-[#1E2D25]'
                              : msg.isError
                                ? 'border border-error/20 bg-error/5 text-error'
                                : 'border-l-[3px] border-l-[#173F35] bg-white text-[#252925] shadow-[0_1px_3px_rgba(28,36,32,0.04)]'
                          }`}
                        >
                          {msg.role === 'assistant' && msg.hasVerificationWarning && (
                            <p
                              role="status"
                              className="mb-2 rounded-md border border-[#E8DDBF] bg-[#FBF7EC] px-2 py-1.5 text-[10px] font-medium text-[#795A2A]"
                            >
                              Numbers could not be fully verified
                            </p>
                          )}
                          {msg.role === 'assistant' && !msg.isError ? (
                            <ReactMarkdown
                              remarkPlugins={[remarkBreaks]}
                              components={ASK_MARKDOWN_COMPONENTS}
                            >
                              {cleanAskAnswer(msg.content)}
                            </ReactMarkdown>
                          ) : (
                            <div className="whitespace-pre-wrap">{msg.content}</div>
                          )}
                          {msg.hasVerificationWarning && msg.retryQuestion && (
                            <button
                              type="button"
                              onClick={() => handleAskAi(msg.retryQuestion, msg.retryAnalysis, true)}
                              disabled={chatLoading || aiHealthStatus !== 'available' || !hasSelectedMarketAnalysis}
                              className="mt-2 rounded-md border border-current px-2 py-1 text-[10px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Retry
                            </button>
                          )}
                        </div>
                      ))}

                      {chatAskError ? (
                        <div role="alert" className="rounded-lg border border-error/20 bg-error/5 px-3 py-2.5 text-[11px] leading-[1.55] text-error">
                          <p>{chatAskError.error}</p>
                          <button
                            type="button"
                            onClick={() => handleAskAi(chatAskError.question, chatAskError.analysis, true)}
                            disabled={chatLoading || aiHealthStatus !== 'available' || !hasSelectedMarketAnalysis}
                            className="mt-2 rounded-md border border-current px-2 py-1 text-[10px] font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Retry
                          </button>
                        </div>
                      ) : chatLoading && (
                        <div role="status" className="rounded-lg border border-[#E8E5DF] bg-white px-3 py-2.5 text-[11px] text-[#686D67]">
                          AMIA is thinking…
                        </div>
                      )}
                      {aiHealthStatus === 'unavailable' && (
                        <p role="alert" className="rounded-lg border border-[#F0D8D5] bg-[#FCF2F1] px-3 py-2 text-[11px] text-[#A33D36]">
                          AI is currently unavailable. KPIs and charts are still available.
                        </p>
                      )}
                    </div>

                    <div className="border-t border-[#ECEAE5] bg-white px-3 py-2.5">
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {[
                          'Which campaign needs attention?',
                          'Which market is performing best?',
                          'What should Maison Allélique consider doing next?',
                        ].map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => handleAskAi(suggestion)}
                            disabled={
                              chatLoading ||
                              aiHealthStatus !== 'available' ||
                              !hasSelectedMarketAnalysis
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[#E4E0D7] bg-white px-2 py-1 text-[9px] leading-3 text-[#343832] transition-colors hover:bg-[#F7F5F0] disabled:opacity-60"
                          >
                            <Sparkles size={10} className="text-[#B9975B]" />
                            {suggestion}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAskAi();
                            }
                          }}
                          placeholder="Ask AMIA about this analysis (e.g., compare channel ROI)..."
                          className="h-9 min-w-0 flex-1 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[11px] text-[#30332F] outline-none focus:border-[#173F35]"
                          disabled={
                            chatLoading ||
                            aiHealthStatus !== 'available' ||
                            !hasSelectedMarketAnalysis
                          }
                        />
                        <button
                          type="button"
                          onClick={() => handleAskAi()}
                          disabled={
                            chatLoading ||
                            aiHealthStatus !== 'available' ||
                            !hasSelectedMarketAnalysis ||
                            !chatInput.trim()
                          }
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#123B30] px-3 text-[10px] font-medium text-white transition-colors hover:bg-[#1B4D3E] disabled:cursor-not-allowed disabled:opacity-55"
                        >
                          {chatLoading ? 'Thinking…' : 'Send Message'}
                          <Send size={12} />
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>

              <div className="flex justify-end border-t border-[#E7E4DE] pt-3">
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#123B30] px-4 text-[12px] font-medium text-white shadow-sm transition-colors hover:bg-[#1B4D3E]"
                  onClick={() => navigate('/recommendations')}
                >
                  Proceed to Recommendations
                  <ArrowRight size={16} className="text-[#D5BE8A]" />
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {activeStep === 3 && (
        <div className={`${recommendationsChatOpen ? '' : 'fade-in '}ml-[30px] space-y-4`}>
          {(restoring || !hasAnalysis) && (
            <div>
            <h1 className="text-[32px] leading-[1.15] font-normal tracking-[-0.02em] text-[#1C1C1C]" style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
              Strategic Recommendations — {selectedMarket}
            </h1>
              <p className="mt-1 text-[13px] leading-5 text-[#555650]">Market-specific actionable intelligence grounded in your campaign data.</p>
            </div>
          )}
          {restoring ? (
            <div className="card p-10 text-center text-sm text-muted">Loading recommendations...</div>
          ) : !hasAnalysis ? (
            <div className="card mx-auto flex w-full max-w-xl flex-col items-center gap-4 p-10 text-center">
              <p className="text-base font-semibold text-text">Please analyze data first</p>
              <p className="text-sm text-muted">We need an analysis before generating recommendations.</p>
              <button type="button" className="btn-primary" onClick={() => navigate('/')}>
                Back to Upload
              </button>
            </div>
          ) : (
            <RecommendationsSection
              key={analysisScope}
              hasFilteredDuplicates={hasFilteredDuplicateRecommendations}
              statusError={recommendationStatusErrors[analysisScope] || ''}
              statuses={recommendationStatusesByScope[analysisScope] ?? {}}
              onStatusChange={async (recommendationId, status) => {
                await saveRecommendationStatus({
                  analysisId: analysisScope,
                  recommendationId,
                  status,
                  userId: USER_ID,
                });
                onRecommendationStatusChange(analysisScope, recommendationId, status);
                const savedEntry = analysisHistory.find(
                  (entry) => entry.id === analysisScope && entry.recommendationsSavedAt,
                );
                if (savedEntry) {
                  const statuses = {
                    ...(savedEntry.recommendationStatuses || {}),
                    [recommendationId]: status,
                  };
                  setAnalysisHistory(saveHistoryEntry({
                    ...savedEntry,
                    recommendationStatuses: statuses,
                    analysis: {
                      ...savedEntry.analysis,
                      recommendation_statuses: statuses,
                    },
                  }));
                }
              }}
              recommendations={displayRecommendations}
              recommendationError={recommendationError}
              onRetryRecommendations={() => setRecommendationRetryCount((count) => count + 1)}
              marketIcpData={marketIcpData}
              marketIcpLoading={loadingMarketIcp}
              marketIcpError={marketIcpError}
              onRetryMarketIcp={retryMarketIcp}
              channelData={simulatorInsights?.channelData || []}
              campaignData={simulatorInsights?.campaignData || []}
              simulatorData={simulatorData}
              market={selectedMarket || analysisRaw?.market || ''}
              kpis={filteredKpis || displayInsights?.kpis || {}}
              fileName={selectedMarketAnalysis?.file_name || selectedMarketAnalysis?.filename || selectedFile?.name || 'Uploaded data'}
              title="Strategic Recommendations"
              loading={loadingRecommendations || loadingRecommendationStatuses}
              historySaved={Boolean(savedRecommendationHistoryEntry)}
              canApplyAll={recommendations.length > 0}
              onStartOver={handleStartOver}
              error={uploadError}
              onBack={() => navigate('/results')}
              onSaveHistory={async () => {
                if (!selectedMarketAnalysis) return;
                const statuses = recommendationStatusesByScope[analysisScope] ?? {};
                const analysisWithDecisions = {
                  ...selectedMarketAnalysis,
                  recommendations: displayRecommendations,
                  recommendation_statuses: statuses,
                };
                const historyEntry = {
                  ...makeHistoryEntry(
                    analysisWithDecisions,
                    selectedMarketInsights,
                    selectedMarket,
                  ),
                  recommendationStatuses: statuses,
                  recommendationsSavedAt: new Date().toISOString(),
                  chatMessages: visibleChatMessages,
                };
                const fingerprint = getAnalysisDatasetFingerprint(historyEntry);
                const existingEntry = analysisHistory.find((entry) =>
                  String(entry.id) === String(historyEntry.id) ||
                  getAnalysisScope(entry.analysis) === analysisScope ||
                  Boolean(fingerprint && fingerprint === getAnalysisDatasetFingerprint(entry)),
                );
                const entryToSave = {
                  ...historyEntry,
                  persisted: existingEntry?.persisted === true,
                  persistedId: existingEntry?.persistedId ||
                    (existingEntry?.persisted ? existingEntry.id : null),
                  saving: Boolean(isSupabaseConfigured && !existingEntry?.persisted),
                  saveError: null,
                };
                setAnalysisHistory(saveHistoryEntry(entryToSave));
                if (isSupabaseConfigured && !existingEntry?.persisted) {
                  try {
                    await persistAnalysisEntry(entryToSave, {
                      userId: USER_ID,
                      fileName: entryToSave.fileName || null,
                      summary: selectedMarketAnalysis?.summary ?? null,
                      insights: selectedMarketAnalysis?.insights ??
                        selectedMarketAnalysis?.kpis ?? null,
                      recommendations: displayRecommendations,
                      rawResponse: entryToSave.analysis,
                    });
                  } catch (error) {
                    navigate('/history');
                    throw error;
                  }
                }
                navigate('/history');
              }}
              chatOpen={recommendationsChatOpen}
              onChatOpenChange={onRecommendationsChatOpenChange}
              chatMessages={visibleChatMessages}
              chatInput={chatInput}
              chatLoading={chatLoading}
              chatError={chatError}
              chatAskError={chatAskError}
              onRetryAsk={() => chatAskError && handleAskAi(chatAskError.question, chatAskError.analysis, true)}
              onChatInputChange={setChatInput}
              onAskAi={(question) =>
                handleAskAi(question, {
                  ...(selectedMarketAnalysis || { insights, kpis: filteredKpis, market: selectedMarket }),
                  recommendations: displayRecommendations,
                  recommendation_statuses: recommendationStatusesByScope[analysisScope] ?? {},
                })
              }
            />
          )}
        </div>
      )}

      {activeStep === 4 && (
        <MarketComparison
          analyses={comparisonAnalyses}
          initialAnalyses={historyComparisonAnalyses}
          onReopenAnalysis={handleReopenAnalysis}
          onSelectionChange={setCompareIds}
          onGenerateSynthesis={generateComparisonSynthesis}
          onBack={() => navigate(historyComparisonAnalyses?.length >= 2 ? '/history' : '/recommendations')}
          backLabel={historyComparisonAnalyses?.length >= 2 ? 'Back to Analysis History' : 'Back to Recommendations'}
          onHistory={() => navigate('/history')}
          onChangeSelected={() => navigate('/history')}
          onAskAmia={(entry) => {
            if (!entry) return;
            setComparisonChatAnalysis(entry);
            setChatInput('');
            setChatMessages([]);
            setChatAskError(null);
            onRecommendationsChatOpenChange(true);
          }}
          chatOpen={recommendationsChatOpen}
          chatMarket={comparisonChatAnalysis?.market || ''}
          chatMessages={visibleChatMessages}
          chatInput={chatInput}
          chatLoading={chatLoading}
          chatError={chatError}
          chatAskError={chatAskError}
          onRetryAsk={() => chatAskError && handleAskAi(chatAskError.question, chatAskError.analysis, true)}
          onChatOpenChange={onRecommendationsChatOpenChange}
          onChatInputChange={setChatInput}
          onAskAi={() => handleAskAi(undefined, comparisonChatAnalysis?.analysis)}
        />
      )}

      {activeStep === 5 && (
        <div className="fade-in ml-[30px] pb-2" aria-label="Analysis history">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="mt-1 text-[32px] leading-[1.15] font-normal tracking-[-0.02em] text-[#1C1C1C]" style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                Analysis History
              </h1>
              <p className="mt-1 text-[13px] leading-5 text-[#555650]">
                Review saved campaign analyses across markets, compare performance, and reopen findings.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleStartOver}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[12px] font-medium text-[#30332F] hover:bg-[#F8F7F4]"
              >
                <Plus size={14} />
                New Analysis
              </button>
              <button
                type="button"
                onClick={() => exportHistoryCsv()}
                disabled={analysisHistory.length === 0}
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1E3A2F] px-3 text-[12px] font-medium text-white hover:bg-[#294B3D] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download size={14} />
                Export History (CSV)
              </button>
            </div>
          </div>

          {exportError && <p role="alert" className="mt-3 rounded-lg border border-[#E6C6C2] bg-[#FFF8F7] px-3 py-2 text-[12px] text-[#9F3933]">{exportError}</p>}
          {!hasDuplicateSelection && overlapWarning && (
            <p role="status" className="mt-3 rounded-lg border border-[#F0DCA8] bg-[#FFF9E8] px-3 py-2 text-[12px] text-[#8A6A1F]">
              {overlapWarning}
            </p>
          )}

          {analysisHistory.length > 0 && (
          <section className="mt-9" aria-labelledby="market-comparison-heading">
            <div className="mb-2.5">
              <h2 id="market-comparison-heading" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#252A25]">
                Latest analysis by market - overview only
              </h2>
              <p className="mt-1 text-[11px] text-[#777B75]">Overview only. Use the saved analyses list below to select analyses for comparison.</p>
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {marketHistory.map(({ market, entry, normalized, topChannel, topChannelRoi }) => {
                const kpis = normalized?.kpis;
                const marketLabel = market === 'United Kingdom (London)' ? 'United Kingdom' : market;
                const isCurrentSession = Boolean(
                  entry &&
                  currentAnalysisScope &&
                  (entry.id === currentAnalysisScope || getAnalysisScope(entry.analysis) === currentAnalysisScope),
                );
                return (
                  <article key={market} className="min-h-[178px] rounded-lg border border-[#E8E5DF] bg-white p-3 shadow-[0_1px_2px_rgba(28,36,32,0.03)]">
                    <div className="flex items-start justify-between gap-2 border-b border-[#F0EEE9] pb-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <MarketFlag market={market} className="h-[14px] w-[21px]" />
                        <div className="min-w-0">
                          <h3 className="truncate text-[12px] font-semibold text-[#202520]">{marketLabel} · {entry ? getCampaignLabel(entry) : 'Campaign performance'}</h3>
                          {entry && <p className="mt-0.5 truncate text-[9px] text-[#7B7F86]">{entry.fileName || 'Uploaded data'}</p>}
                        </div>
                      </div>
                      {entry && (
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-medium ${isCurrentSession ? 'bg-[#F4EEE0] text-[#7A6332]' : 'bg-[#F3F8F5] text-[#315D4A]'}`}>
                          {isCurrentSession ? 'Current Session' : 'Saved'}
                        </span>
                      )}
                    </div>

                    {entry ? (
                      <>
                        <div className="mt-2 space-y-1">
                          {[
                            ['Total Spend', formatHistoryMoney(kpis?.totalSpend)],
                            ['Total Revenue', formatHistoryMoney(kpis?.totalRevenue)],
                            ['Overall ROI', formatRoi(kpis?.roi)],
                            ['Conversions', hasNumericValue(kpis?.conversions) ? `${Number(kpis.conversions).toLocaleString()} units` : 'N/A'],
                          ].map(([label, value]) => (
                            <div key={label} className="flex items-center justify-between gap-2 text-[10px] leading-[15px]">
                              <span className="text-[#686D67]">{label}</span>
                              {label === 'Overall ROI' && hasNumericValue(kpis?.roi) ? (
                                <span className="rounded-full bg-[#E4F2E9] px-2 py-0.5 font-semibold text-[#2E6B4C]">{value}</span>
                              ) : (
                                <span className="truncate font-medium text-[#272C27]">{value}</span>
                              )}
                            </div>
                          ))}
                        </div>
                        <p className="mt-2 truncate border-t border-[#F0EEE9] pt-1.5 text-[9px] text-[#586158]">
                          Top Channel: <span className="font-semibold text-[#315D4A]">{topChannel || 'Not available'}</span>{hasNumericValue(topChannelRoi) ? ` (${formatRoi(topChannelRoi)} ROI)` : ''}
                        </p>
                      </>
                    ) : (
                      <p className="py-12 text-center text-[10px] text-[#8A8F86]">No saved analysis for this market.</p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
          )}

          <section className="mt-9" aria-labelledby="saved-analysis-heading">
            <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p id="saved-analysis-heading" className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#252A25]">
                  Select 2-3 saved analyses. Same-market comparisons are allowed.
                </p>
                <p className="mt-1 text-[11px] text-[#777B75]">{compareIds.length} of 3 selected</p>
              </div>
              {compareIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCompareIds([])}
                  className="rounded-lg border border-[#DAD7D1] bg-white px-3 py-2 text-[11px] font-medium text-[#3A3A3A] hover:bg-[#FAF9F6]"
                >
                  Clear comparison ({compareIds.length})
                </button>
              )}
            </div>
            {compareIds.length >= MAX_COMPARISON_ANALYSES && <p className="mb-2 text-[11px] text-[#8A6A3D]">{MAX_SELECTION_MESSAGE}</p>}

            {historyError && (
              <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E6C6C2] bg-[#FFF8F7] px-3 py-2.5 text-[12px] text-[#9F3933]">
                <span>{historyError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryError('');
                    setHistoryLoaded(false);
                    setHistoryLoading(true);
                    setHistoryRetryCount((count) => count + 1);
                  }}
                  disabled={historyLoading}
                  className="rounded-md border border-[#D9A7A2] bg-white px-2.5 py-1 font-semibold disabled:opacity-60"
                >
                  Retry
                </button>
              </div>
            )}

            {analysisHistory.length === 0 ? (
              historyError ? null : historyLoading || !historyLoaded ? (
                <p role="status" className="rounded-xl border border-dashed border-[#DAD7D1] bg-white px-5 py-10 text-center text-[12px] text-[#777B75]">
                  Loading Analysis History...
                </p>
              ) : (
              <div className="rounded-xl border border-dashed border-[#DAD7D1] bg-white px-5 py-10 text-center">
                <p className="text-[14px] font-medium text-[#343832]">No saved analyses yet</p>
                <p className="mt-1 text-[12px] text-[#7B7F86]">Complete an analysis to see its campaign results and decisions here.</p>
                  <button type="button" onClick={handleStartOver} className="mt-4 rounded-lg bg-[#1E3A2F] px-3 py-2 text-[11px] font-medium text-white">Go to Step 1</button>
              </div>
              )
            ) : (
              <div className="space-y-3.5">
                {sortedHistory.map((item) => {
                  const selectedForCompare = compareIds.some((id) => String(id) === String(item.id));
                  const isDuplicateSelection = duplicateIds.has(String(item.id));
                  const duplicateOfName = duplicateOfById.get(String(item.id));
                  const isDeleting = Boolean(deletingAnalysisIds[String(item.id)]);
                  const market = getMarketKey(item.market || item.analysis?.market);
                  const statusCounts = getDecisionCounts(item);
                  const accent = market === 'China'
                    ? 'border-l-[#7FA98C]'
                    : market === 'United Kingdom (London)'
                      ? 'border-l-[#C9A96E]'
                      : market === 'Chile'
                        ? 'border-l-[#C88D7E]'
                        : 'border-l-[#8A9DA8]';
                  return (
                    <article key={item.id} className={`w-full min-w-0 overflow-hidden rounded-lg border border-l-4 bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(28,36,32,0.03)] ${accent} ${isDuplicateSelection ? 'border-[#D96C5C] ring-1 ring-[#D96C5C]/30 bg-[#FFF8F7]' : selectedForCompare ? 'border-[#7FA98C] ring-1 ring-[#7FA98C]/30' : 'border-[#E8E5DF]'}`}>
                      <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:flex-wrap xl:items-center xl:justify-between">
                        <div className="min-w-0 flex-1 xl:min-w-[220px]">
                          <div className="flex min-w-0 flex-nowrap items-center gap-2">
                            <MarketFlag market={market} />
                            <h3 title={`${market} · ${getCampaignLabel(item)}`} className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#252A25]">{market} · {getCampaignLabel(item)}</h3>
                          </div>
                          <p className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5 text-[10px] text-[#8A8F86]">
                            <CalendarDays size={12} />
                            <span className="shrink-0">Saved {formatHistoryDateCompact(item.createdAt)}</span>
                            <span className="shrink-0 text-[#C7C4BD]">|</span>
                            <span title={item.fileName || 'Uploaded data'} className={item.fileName ? 'min-w-0 max-w-[140px] truncate' : 'shrink-0 whitespace-nowrap'}>{item.fileName || 'Uploaded data'}</span>
                          </p>
                          {item.saving && <p role="status" className="mt-1 text-[10px] text-[#7B7F86]">Saving...</p>}
                          {item.saveError && <p role="alert" className="mt-1 text-[10px] font-medium text-[#A34A43]">{item.saveError}</p>}
                        </div>

                        {(() => {
                          const kpis = normalizeInsights(item.analysis).kpis;
                          return (
                            <div className="grid min-w-[250px] grid-cols-3 gap-2 text-[10px]" aria-label={`${market} key KPIs`}>
                              <div><p className="text-[#8A8F86]">Spend</p><p className="font-semibold text-[#30342F]">{formatHistoryMoney(kpis.totalSpend)}</p></div>
                              <div><p className="text-[#8A8F86]">Revenue</p><p className="font-semibold text-[#30342F]">{formatHistoryMoney(kpis.totalRevenue)}</p></div>
                              <div><p className="text-[#8A8F86]">ROI</p><p className="font-semibold text-[#30342F]">{formatRoi(kpis.roi)}</p></div>
                            </div>
                          );
                        })()}

                        <div className="flex flex-wrap gap-1.5 xl:min-w-[275px] xl:justify-center">
                          {statusCounts ? (
                            <>
                              <span className="rounded-full bg-[#EAF3ED] px-2 py-1 text-[10px] font-medium text-[#2E6B4C]">{statusCounts.approved} Approved</span>
                              {statusCounts.pending !== null && <span className="rounded-full bg-[#F4F1E9] px-2 py-1 text-[10px] font-medium text-[#78663C]">{statusCounts.pending} Pending Review</span>}
                              <span className="rounded-full bg-[#F9ECEA] px-2 py-1 text-[10px] font-medium text-[#A34A43]">{statusCounts.rejected} Rejected</span>
                              {statusCounts.later > 0 && <span className="rounded-full bg-[#EEF1F4] px-2 py-1 text-[10px] font-medium text-[#5D6874]">{statusCounts.later} Later</span>}
                            </>
                          ) : (
                            <span className="rounded-full bg-[#F2F1ED] px-2 py-1 text-[10px] font-medium text-[#777B75]">Decision statuses not saved</span>
                          )}
                        </div>

                        <div className="flex min-w-0 flex-wrap gap-1.5 xl:justify-end">
                          <button type="button" aria-pressed={selectedForCompare} onClick={() => toggleCompare(item.id)} disabled={!selectedForCompare && compareIds.length >= MAX_COMPARISON_ANALYSES} title={!selectedForCompare && compareIds.length >= MAX_COMPARISON_ANALYSES ? 'Maximum 3 - to keep chart readable' : undefined} className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-lg border px-2.5 text-[10px] font-semibold ${selectedForCompare ? 'border-[#1E3A2F] bg-[#1E3A2F] text-white' : 'border-[#DAD7D1] bg-white text-[#3A3A3A] hover:bg-[#FAF9F6]'} disabled:cursor-not-allowed disabled:opacity-50`}>
                            {selectedForCompare ? 'Selected' : (!selectedForCompare && compareIds.length >= MAX_COMPARISON_ANALYSES ? 'Max 3 selected' : 'Compare')}
                          </button>
                          <button type="button" onClick={() => exportHistoryCsv([item])} className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#DAD7D1] bg-white px-2.5 text-[10px] font-semibold text-[#3A3A3A] hover:bg-[#FAF9F6]">
                            <Download size={12} />
                            Export CSV
                          </button>
                          <button type="button" onClick={() => handleReopenAnalysis(item)} className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1E3A2F] bg-[#1E3A2F] px-2.5 text-[10px] font-semibold text-white hover:bg-[#294B3D]">
                            Reopen Analysis
                            <ArrowRight size={12} />
                          </button>
                          <button
                            type="button"
                            aria-label={isDeleting ? `Deleting analysis ${item.fileName || 'Uploaded data'}` : `Delete analysis ${item.fileName || 'Uploaded data'}`}
                            title={isDeleting ? 'Deleting...' : 'Delete analysis'}
                            disabled={isDeleting}
                            onClick={() => setAnalysisToDelete(item)}
                            className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E8C9C5] bg-[#FFF2F1] px-2.5 text-[10px] font-semibold text-[#A34A43] hover:bg-[#F9E6E3] disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            {isDeleting ? 'Deleting...' : <Trash2 size={13} />}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <div className={`sticky bottom-0 z-10 -mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 backdrop-blur-sm md:-mx-5 md:px-5 ${hasDuplicateSelection || compareError ? 'border-[#E6C6C2] bg-[#FFF6F5]/95' : 'border-[#E7E4DE] bg-[#FAF9F6]/95'}`}>
            <button type="button" onClick={() => navigate('/recommendations')} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[11px] font-medium text-[#3A3A3A] hover:bg-[#FAF9F6]">
              <ArrowLeft size={14} />
              Back to Strategic Recommendations
            </button>
            <div className="flex flex-wrap items-center gap-3 justify-end">
              {(hasDuplicateSelection || compareError) && (
                <p role="alert" className="text-[12px] font-medium text-[#B0443A]">
                  ⚠️ {compareError || DUPLICATE_SELECTION_MESSAGE}
                </p>
              )}
              <p className="text-[12px] font-medium text-[#555650]">{compareIds.length} selected</p>
              <button
                type="button"
                disabled={compareIds.length < 2 || hasDuplicateSelection}
                onClick={compareSelectedAnalyses}
                title={hasDuplicateSelection ? DUPLICATE_SELECTION_MESSAGE : undefined}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1E3A2F] px-4 text-[12px] font-semibold text-white shadow-sm transition-colors hover:bg-[#294B3D] disabled:cursor-not-allowed disabled:border disabled:border-[#DAD7D1] disabled:bg-white disabled:text-[#777B75] disabled:shadow-none"
              >
                {hasDuplicateSelection
                  ? 'Remove duplicate to compare'
                  : `Compare Selected (${compareIds.length}) →`}
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteToast && (
        <div
          role={deleteToast.type === 'error' ? 'alert' : 'status'}
          aria-live={deleteToast.type === 'error' ? 'assertive' : 'polite'}
          className={`fixed bottom-5 right-5 z-[80] rounded-lg border px-4 py-3 text-sm shadow-lg ${
            deleteToast.type === 'error'
              ? 'border-[#E6C6C2] bg-[#FFF8F7] text-[#9F3933]'
              : 'border-[#CFE0D6] bg-[#F3F8F5] text-[#24543D]'
          }`}
        >
          {deleteToast.message}
        </div>
      )}

      {analysisToDelete && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#171C19]/45 px-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-analysis-title"
            className="w-full max-w-md rounded-xl border border-[#E8E5DF] bg-white p-5 shadow-xl"
          >
            <h2 id="delete-analysis-title" className="text-[17px] font-semibold text-[#252A25]">
              Delete analysis?
            </h2>
            <p className="mt-2 text-[13px] leading-5 text-[#62685F]">
              Are you sure? Delete this analysis and its decisions? This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAnalysisToDelete(null)}
                className="h-9 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[12px] font-medium text-[#3A3A3A] hover:bg-[#FAF9F6]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteAnalysis()}
                className="h-9 rounded-lg bg-[#A34A43] px-3 text-[12px] font-semibold text-white hover:bg-[#8F3E35]"
              >
                Delete
              </button>
            </div>
          </section>
        </div>
      )}

    </main>
  );
}
