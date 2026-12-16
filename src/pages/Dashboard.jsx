import { ArrowLeft, ArrowRight, CalendarDays, Download, FileText, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChartsSection from '../components/ChartsSection';
import KpiCards from '../components/KpiCards';
import RecommendationsSection from '../components/RecommendationsSection';
import StepIndicator from '../components/StepIndicator';
import UploadSection from '../components/UploadSection';
import { toCsvString } from '../utils/csvExport';
import { formatCsvDateAsText, getDateRange } from '../utils/formatters';
import {
  aggregateInsightsCsvRows,
  normalizeDateValue,
  parseInsightsCsv,
} from '../utils/insightsData';
import { createSampleMarketingCsv } from '../utils/sampleMarketingCsv';
import {
  createAnalysisScopeId,
  getAnalysisScope,
} from '../utils/recommendationScope';
import {
  analyzeFile,
  askQuestion,
  getAnalysisHistory,
  getRecommendations,
  getSampleInsights,
} from '../services/api';
import {
  getLatestAnalysisFromDb,
  saveAnalysisToDb,
} from '../services/supabaseDb';
import { isSupabaseConfigured } from '../services/supabase';

const STEP_COPY = {
  1: {
    kicker: 'Step 1 of 3 • Getting started',
    title: 'Upload your data',
    description: 'Start with a CSV export to prepare campaign insights',
  },
  2: {
    kicker: 'Step 2 of 3 - Here’s what your data is saying',
    title: 'Performance insights',
    description: 'Channel performance and budget efficiency overview',
  },
  3: {
    kicker: 'Step 3 of 3 • Next actions',
    title: 'Recommendations',
    description: 'Actionable AI insights to optimize campaign ROI',
  },
};

const USER_ID = 'demo-user';
const LAST_ANALYSIS_KEY = `lastAnalysis:${USER_ID}`;
const ANALYSIS_HISTORY_KEY = `analysisHistory:${USER_ID}`;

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
}

function getStoredUpload() {
  return safeParse(localStorage.getItem(UPLOAD_STORAGE_KEY));
}

function clearStoredUpload() {
  localStorage.removeItem(UPLOAD_STORAGE_KEY);
}

function getStoredHistory() {
  const parsed = safeParse(localStorage.getItem(ANALYSIS_HISTORY_KEY));
  return Array.isArray(parsed) ? parsed : [];
}

function saveHistoryEntry(entry) {
  if (!entry) return [];
  const current = getStoredHistory();
  const next = [entry, ...current.filter((item) => item.id !== entry.id)].slice(0, 20);
  localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(next));
  return next;
}

function makeHistoryEntry(analysisResult, insights, selectedMarket) {
  const scope = getAnalysisScope(analysisResult);
  const kpis = insights?.kpis || analysisResult?.kpis || {};
  const roi = kpis.roi ?? kpis.ROI ?? null;
  return {
    id: scope || `analysis-${Date.now()}`,
    market: analysisResult?.market || selectedMarket || 'Unknown',
    fileName: analysisResult?.file_name || analysisResult?.filename || analysisResult?.fileName || 'Uploaded data',
    createdAt: analysisResult?.created_at || new Date().toISOString(),
    roi,
    analysis: analysisResult,
  };
}

function numericOrNull(...values) {
  const value = values.find((candidate) => candidate !== null && candidate !== undefined && candidate !== '');
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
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

  const channelData = Array.isArray(channelSource)
    ? channelSource.map((item) => ({
        channel: item.channel ?? item.name ?? 'Unknown',
        spend: numericOrNull(item.spend, item.total_spend),
        revenue: numericOrNull(item.revenue, item.total_revenue),
        conversions: numericOrNull(item.conversions, item.total_conversions),
        roi: numericOrNull(item.roi),
        clicks: numericOrNull(item.clicks, item.total_clicks),
      }))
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
    roi: numericOrNull(raw.roi) ?? derivedRoi,
    ctr: numericOrNull(raw.ctr, raw.avg_ctr, raw.avgCTR, raw.avgCtr) ?? derivedCtr,
    cpc: numericOrNull(raw.cpc, raw.avg_cpc),
    conversions:
      numericOrNull(raw.total_conversions, raw.conversions) ??
      sumField(channelData, 'conversions') ??
      sumField(weeklyTrend, 'conversions'),
    clicks,
    impressions,
    costPerConversion: numericOrNull(raw.cost_per_conversion, raw.costPerConversion),
  };

  return {
    kpis,
    channelData,
    weeklyTrend,
    bestChannel: src.bestChannel ?? src.best_channel ?? derivedBest,
  };
}

function normalizeRecommendations(payload) {
  const list = payload?.recommendations ?? payload?.data ?? payload;
  if (!Array.isArray(list)) {
    throw new Error('AI did not return a valid recommendations list.');
  }
  return list;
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
      spend !== null && revenue !== null && spend !== 0
        ? ((revenue - spend) / spend) * 100
        : fallback?.roi ?? null,
    ctr:
      clicks !== null && impressions !== null && impressions !== 0
        ? (clicks / impressions) * 100
        : fallback?.ctr ?? null,
    clicks: clicks ?? fallback?.clicks ?? null,
    impressions: impressions ?? fallback?.impressions ?? null,
    conversions: sumField(trend, 'conversions') ?? fallback?.conversions ?? null,
  };
}

export default function Dashboard({
  routeStep = 1,
  recommendationStatusesByScope = {},
  onRecommendationStatusChange = () => {},
  onClearRecommendationStatuses = () => {},
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [selectedMarket, setSelectedMarket] = useState('China');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [analysisHistory, setAnalysisHistory] = useState(() => getStoredHistory());
  const [compareIds, setCompareIds] = useState([]);

  useEffect(() => {
    let cancelled = false;
    const loadHistory = async () => {
      try {
        const res = await getAnalysisHistory(USER_ID);
        const rows = Array.isArray(res?.analyses) ? res.analyses : Array.isArray(res) ? res : [];
        if (!cancelled && rows.length > 0) {
          const mapped = rows.map((row) => {
            const analysis = row?.raw_response || row;
            const insightsObj = normalizeInsights(analysis);
            return {
              id: String(row?.id || getAnalysisScope(analysis) || `${row?.file_name || 'analysis'}-${row?.created_at || Math.random()}`),
              market: analysis?.market || row?.market || 'Unknown',
              fileName: row?.file_name || analysis?.file_name || analysis?.filename || 'Uploaded data',
              createdAt: row?.created_at || analysis?.created_at || new Date().toISOString(),
              roi: insightsObj?.kpis?.roi ?? row?.kpis?.roi ?? null,
              analysis,
            };
          });
          setAnalysisHistory((prev) => {
            const byId = new Map();
            [...mapped, ...prev].forEach((item) => { if (item?.id) byId.set(item.id, item); });
            const merged = Array.from(byId.values()).slice(0, 20);
            localStorage.setItem(ANALYSIS_HISTORY_KEY, JSON.stringify(merged));
            return merged;
          });
        }
      } catch (error) {
        console.warn('Could not load analysis history:', error);
      }
    };
    loadHistory();
    return () => { cancelled = true; };
  }, []);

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
  const [loading, setLoading] = useState(false);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationsSummary, setRecommendationsSummary] = useState(null);
  const [restoring, setRestoring] = useState(false);

  const handleAskAi = async (questionOverride) => {
    const question = String(questionOverride ?? chatInput).trim();
    if (!question || chatLoading) return;

    const userMessage = { role: 'user', content: question };
    const nextMessages = [...chatMessages, userMessage];
    setChatMessages(nextMessages);
    setChatInput('');
    setChatError('');
    setChatLoading(true);

    try {
      const analysis = analysisRaw || { insights, kpis: filteredKpis, market: selectedMarket };
      const response = await askQuestion(question, {
        market: selectedMarket,
        analysis,
        history: nextMessages,
      });

      let answer = '';
      if (typeof response === 'string') {
        answer = response;
      } else if (response?.answer || response?.response || response?.message) {
        answer = response.answer || response.response || response.message;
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

      setChatMessages((prev) => [...prev, { role: 'assistant', content: answer }]);
    } catch (error) {
      console.error('Ask AI failed:', error);
      setChatError('AI unavailable');
      setChatMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'AI unavailable', isError: true },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const activeStep = routeStep;
  const isRecommendationsStep = activeStep === 3;
  const hasAnalysis = Boolean(isValidAnalysis(analysisRaw) && insights);

  const completedSteps = useMemo(() => {
    const done = [];
    if (activeStep > 1 && (hasAnalysis || selectedFile)) done.push(1);
    if (activeStep > 2 && hasAnalysis) done.push(2);
    return done;
  }, [activeStep, hasAnalysis, selectedFile]);

  // Restore analysis on /results or /recommendations if missing (refresh/direct link).
  // Guard: only show results/recommendations when a VALID analysis exists.
  useEffect(() => {
    if (activeStep === 1) return;
    if (isValidAnalysis(analysisRaw) && insights) return;

    let cancelled = false;
    const restore = async () => {
      const local = getStoredAnalysis();
      if (isValidAnalysis(local)) {
        if (!cancelled) {
          setAnalysisRaw(local);
          setInsights(normalizeInsights(local));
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
  }, [activeStep, analysisRaw, insights, navigate]);

  // Load recommendations when on /recommendations.
  useEffect(() => {
    if (activeStep !== 3) return;
    const insightsForRecs =
      (isValidAnalysis(location.state?.insights) && location.state?.insights) ||
      (isValidAnalysis(analysisRaw) && analysisRaw) ||
      (isValidAnalysis(getStoredAnalysis()) && getStoredAnalysis());
    if (!isValidAnalysis(insightsForRecs)) return;

    let cancelled = false;
    const load = async () => {
      setLoadingRecommendations(true);
      try {
        console.log('Sending to recommendations:', insightsForRecs);
        const result = await getRecommendations(insightsForRecs);
        if (!cancelled) {
          setRecommendations(normalizeRecommendations(result));
          setRecommendationsSummary(result?.summary ?? null);
        }
      } catch (error) {
        console.error('Recommendations load error:', error);
        if (!cancelled) {
          setRecommendations([]);
          setRecommendationsSummary(null);
          setUploadError('AI is unavailable, please try again.');
        }
      } finally {
        if (!cancelled) setLoadingRecommendations(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [activeStep, analysisRaw, location.state]);

  const handleFileSelect = async (file) => {
    setUploadError('');
    setFileInvalid(false);
    setSelectedFile(file);
    setRecommendations([]);
    setRecommendationsSummary(null);

    try {
      const content = await file.text();
      const validation = parseInsightsCsv(content);
      setFileContent(content);
      if (validation.error) {
        setFileInvalid(true);
        setUploadError(validation.error);
      }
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
    } catch {
      setFileContent('');
      setUploadError('Could not read the selected file. Please try again.');
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setFileContent('');
    setUploadError('');
    setFileInvalid(false);
    clearStoredUpload();
  };

  const handleAnalyze = async () => {
    if (loading) return;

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
    setLoading(true);
    try {
      const analysisResult = {
        ...(await analyzeFile(selectedFile, { market: selectedMarket })),
        client_analysis_id: createAnalysisScopeId(),
        market: selectedMarket,
      };
      console.log('Analyze result (dashboard):', analysisResult);

      onClearRecommendationStatuses();
      const normalizedInsights = normalizeInsights(analysisResult);
      setAnalysisRaw(analysisResult);
      setInsights(normalizedInsights);
      setSelectedDateRange(null);
      setDatePickerOpen(false);
      setDateRangeError('');
      setExportError('');
      setRecommendations([]);
      setRecommendationsSummary(null);
      storeAnalysis(analysisResult); // local cache
      const historyEntry = makeHistoryEntry(analysisResult, normalizedInsights, selectedMarket);
      setAnalysisHistory(saveHistoryEntry(historyEntry));

      // Save to Supabase (source of truth)
      if (isSupabaseConfigured) {
        try {
          await saveAnalysisToDb({
            userId: USER_ID,
            fileName: selectedFile?.name || null,
            summary: analysisResult?.summary ?? null,
            insights: analysisResult?.insights ?? analysisResult?.kpis ?? null,
            recommendations: analysisResult?.recommendations ?? null,
            rawResponse: analysisResult,
          });
        } catch (dbError) {
          console.error('Failed to save analysis to Supabase:', dbError);
          // Do not block showing results; show a real error.
          setUploadError(dbError.message || 'Could not save analysis to Supabase.');
        }
      } else {
        console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
      }

      // URL-based navigation (not state-only)
      navigate('/results');
    } catch (error) {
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
      setLoading(false);
    }
  };

  const handleUseSampleData = async () => {
    if (loading) return;

    setUploadError('');
    setLoading(true);
    try {
      const sampleResult = {
        ...(await getSampleInsights({ market: selectedMarket })),
        client_analysis_id: createAnalysisScopeId(),
        market: selectedMarket,
      };
      console.log('Sample insights result:', sampleResult);
      onClearRecommendationStatuses();
      const normalizedInsights = normalizeInsights(sampleResult);

      setAnalysisRaw(sampleResult);
      setInsights(normalizedInsights);
      setSelectedDateRange(null);
      setDatePickerOpen(false);
      setDateRangeError('');
      setExportError('');
      setRecommendations([]);
      setRecommendationsSummary(null);
      storeAnalysis(sampleResult); // local cache
      const historyEntry = makeHistoryEntry(sampleResult, normalizedInsights, selectedMarket);
      setAnalysisHistory(saveHistoryEntry(historyEntry));

      if (isSupabaseConfigured) {
        try {
          await saveAnalysisToDb({
            userId: USER_ID,
            fileName: 'sample-data.csv',
            summary: sampleResult?.summary ?? null,
            insights: sampleResult?.insights ?? sampleResult?.kpis ?? null,
            recommendations: sampleResult?.recommendations ?? null,
            rawResponse: sampleResult,
          });
        } catch (dbError) {
          console.error('Failed to save sample analysis to Supabase:', dbError);
        }
      } else {
        console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
      }

      navigate('/results');
    } catch (error) {
      console.error('Sample data error:', error);
      setUploadError(error.message || 'Failed to load sample insights.');
    } finally {
      setLoading(false);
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
    onClearRecommendationStatuses();
    setSelectedFile(null);
    setFileContent('');
    setUploadError('');
    setAnalysisRaw(null);
    setInsights(null);
    setSelectedDateRange(null);
    setDatePickerOpen(false);
    setDateRangeError('');
    setExportError('');
    setRecommendations([]);
    setRecommendationsSummary(null);
    setLoading(false);
    setLoadingRecommendations(false);
    clearStoredUpload();
    localStorage.removeItem(LAST_ANALYSIS_KEY);
    localStorage.removeItem('lastAnalysis');
    localStorage.removeItem('lastInsights');
    Object.keys(localStorage)
      .filter(
        (key) =>
          key === 'appliedRecommendations:demo-user' ||
          key.startsWith('appliedRecommendations:demo-user:'),
      )
      .forEach((key) => localStorage.removeItem(key));
    navigate('/');
  };

  const step = STEP_COPY[activeStep] || STEP_COPY[1];
  const displayInsights = insights || normalizeInsights({});
  const displayRecommendations = recommendations;
  const analysisScope = getAnalysisScope(analysisRaw);
  const parsedCsv = useMemo(() => parseInsightsCsv(fileContent), [fileContent]);
  const hasCsvContent = Boolean(fileContent.trim());
  const useCsvData = hasCsvContent && !parsedCsv.error && parsedCsv.rows.length > 0;
  const availableDates = useMemo(() => {
    const sourceDates = useCsvData
      ? parsedCsv.rows.map((row) => row.date)
      : displayInsights.weeklyTrend.map((point) => point.date);
    return [...new Set(sourceDates.map(normalizeDateValue).filter(Boolean))].sort();
  }, [displayInsights.weeklyTrend, parsedCsv.rows, useCsvData]);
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
    : filterByDateRange(displayInsights.weeklyTrend, activeDateRange);
  const filteredChannelData = useCsvData
    ? aggregatedCsvInsights.channelData
    : isFullDateRange
      ? displayInsights.channelData
      : [];
  const filteredKpis = useCsvData
    ? aggregatedCsvInsights.kpis
    : summarizeTrend(filteredTrend, isFullDateRange ? displayInsights.kpis : null);
  const filteredBestChannel = useCsvData
    ? aggregatedCsvInsights.bestChannel
    : isFullDateRange
      ? displayInsights.bestChannel
      : null;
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

  const formatRoi = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return 'N/A';
    return `${n.toFixed(2)}x`;
  };

  const handleReopenAnalysis = (entry) => {
    const analysis = entry?.analysis;
    if (!isValidAnalysis(analysis)) return;
    const normalized = normalizeInsights(analysis);
    onClearRecommendationStatuses();
    setAnalysisRaw(analysis);
    setInsights(normalized);
    setSelectedMarket(entry?.market || analysis?.market || 'China');
    setSelectedDateRange(null);
    setDatePickerOpen(false);
    setDateRangeError('');
    setExportError('');
    setRecommendations([]);
    setRecommendationsSummary(null);
    setChatMessages([]);
    setChatError('');
    storeAnalysis(analysis);
    setHistoryOpen(false);
    navigate('/results');
  };

  const toggleCompare = (id) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length < 2) return [...prev, id];
      return [prev[1], id];
    });
  };

  const compareItems = compareIds
    .map((id) => analysisHistory.find((item) => item.id === id))
    .filter(Boolean)
    .slice(0, 2);
  const compareA = compareItems[0] ? normalizeInsights(compareItems[0].analysis) : null;
  const compareB = compareItems[1] ? normalizeInsights(compareItems[1].analysis) : null;
  const compareRows = compareA && compareB
    ? [
        ['Revenue', compareA.kpis?.revenue, compareB.kpis?.revenue],
        ['Spend', compareA.kpis?.spend, compareB.kpis?.spend],
        ['ROI', compareA.kpis?.roi, compareB.kpis?.roi],
        ['Conversions', compareA.kpis?.conversions, compareB.kpis?.conversions],
        ['CTR', compareA.kpis?.ctr, compareB.kpis?.ctr],
        ['CPA', compareA.kpis?.cpa, compareB.kpis?.cpa],
      ].map(([label, a, b]) => {
        const na = Number(a);
        const nb = Number(b);
        const valid = Number.isFinite(na) && Number.isFinite(nb);
        return { label, a, b, delta: valid ? nb - na : null };
      })
    : [];

  return (
    <main
      className={`mx-auto flex w-full flex-col gap-8 px-6 py-8 xl:gap-[44px] xl:pt-10 xl:pb-10 ${
        isRecommendationsStep
          ? 'max-w-[992px] lg:px-0'
          : activeStep === 2
            ? 'max-w-[1400px] xl:px-7'
            : 'max-w-[1400px] xl:px-0'
      }`}
    >
      <div
        className={`card fade-in rounded-full p-3 shadow-[0_8px_20px_rgba(28,36,32,0.10)] sm:px-4 sm:py-4 xl:px-6 xl:py-[21px] ${
          isRecommendationsStep
            ? 'relative left-1/2 w-[calc(100vw-48px)] max-w-[1070px] -translate-x-1/2'
            : 'mx-auto w-full max-w-[1070px]'
        }`}
      >
        <StepIndicator
          currentStep={activeStep}
          completedSteps={completedSteps}
          onStepChange={handleStepChange}
        />
      </div>

      <div className="fade-in grid gap-4 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-border bg-white p-4">
          <label htmlFor="market-select" className="block text-sm font-medium text-muted">
            Target Market
          </label>
          <select
            id="market-select"
            value={selectedMarket}
            onChange={(e) => setSelectedMarket(e.target.value)}
            className="mt-2 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-primary"
          >
            {MARKETS.map((market) => (
              <option key={market.value} value={market.value}>
                {market.label}
              </option>
            ))}
          </select>
          <p className="mt-3 text-sm text-muted">
            Selected market: <span className="font-semibold text-text">{selectedMarket}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE8E2] bg-[#F7FAF8] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">Market Focus</p>
              <p className="mt-2 text-base font-semibold text-text">{selectedMarket}</p>
              <p className="mt-1 text-sm text-muted">
                {MARKETS.find((m) => m.value === selectedMarket)?.info}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="inline-flex h-9 items-center rounded-lg border border-primary/25 bg-white px-3 text-xs font-semibold text-primary hover:bg-primary/5"
            >
              {historyOpen ? 'Hide History' : 'History'}
            </button>
          </div>
        </div>
      </div>

      {historyOpen && (
        <section className="fade-in card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">History</p>
              <h3 className="mt-1 text-lg font-semibold text-text">Previous analyses</h3>
              <p className="mt-1 text-sm text-muted">Reopen a past analysis or select two to compare KPIs.</p>
            </div>
            {compareIds.length > 0 && (
              <button type="button" className="btn-secondary !px-3 !py-2 text-xs" onClick={() => setCompareIds([])}>
                Clear compare ({compareIds.length})
              </button>
            )}
          </div>

          {analysisHistory.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-border bg-background/40 px-4 py-4 text-sm text-muted">
              No saved analyses yet. Run an analysis and it will appear here automatically.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-[0.06em] text-muted">
                    <th className="px-2 py-2">Market</th>
                    <th className="px-2 py-2">File</th>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">ROI</th>
                    <th className="px-2 py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {analysisHistory.map((item) => {
                    const selectedForCompare = compareIds.includes(item.id);
                    return (
                      <tr key={item.id} className="border-b border-border/60 align-middle">
                        <td className="px-2 py-3 text-text">{item.market || 'Unknown'}</td>
                        <td className="px-2 py-3 text-text">{item.fileName || 'Uploaded data'}</td>
                        <td className="px-2 py-3 text-muted">{formatHistoryDate(item.createdAt)}</td>
                        <td className="px-2 py-3 font-medium text-text">{formatRoi(item.roi)}</td>
                        <td className="px-2 py-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleReopenAnalysis(item)}
                              className="rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10"
                            >
                              Reopen
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCompare(item.id)}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                                selectedForCompare
                                  ? 'border-primary bg-primary text-white'
                                  : 'border-border bg-white text-text hover:bg-primary/5'
                              }`}
                            >
                              {selectedForCompare ? 'Selected' : 'Compare'}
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

          {compareItems.length === 2 && (
            <div className="mt-5 rounded-xl border border-border bg-background/30 p-4">
              <h4 className="text-sm font-semibold text-text">Comparison (A vs B)</h4>
              <p className="mt-1 text-xs text-muted">
                A: {compareItems[0].fileName} ({compareItems[0].market}) · B: {compareItems[1].fileName} ({compareItems[1].market})
              </p>
              <div className="mt-3 overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase tracking-[0.06em] text-muted">
                      <th className="px-2 py-2">KPI</th>
                      <th className="px-2 py-2">A</th>
                      <th className="px-2 py-2">B</th>
                      <th className="px-2 py-2">Difference (B - A)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compareRows.map((row) => (
                      <tr key={row.label} className="border-b border-border/60">
                        <td className="px-2 py-2 font-medium text-text">{row.label}</td>
                        <td className="px-2 py-2 text-muted">{Number.isFinite(Number(row.a)) ? Number(row.a).toLocaleString(undefined, { maximumFractionDigits: 2 }) : 'N/A'}</td>
                        <td className="px-2 py-2 text-muted">{Number.isFinite(Number(row.b)) ? Number(row.b).toLocaleString(undefined, { maximumFractionDigits: 2 }) : 'N/A'}</td>
                        <td className={`px-2 py-2 font-medium ${row.delta == null ? 'text-muted' : row.delta > 0 ? 'text-success' : row.delta < 0 ? 'text-error' : 'text-muted'}`}>
                          {row.delta == null ? 'N/A' : `${row.delta > 0 ? '+' : ''}${row.delta.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {!isRecommendationsHeader && (
        <section
          className={
            isInsightsHeader || isUploadHeader
              ? `fade-in relative z-20 flex flex-col rounded-2xl border border-border bg-white/70 ${
                  isUploadHeader
                    ? 'mx-3 gap-5 px-5 py-3 sm:mx-5 sm:px-8 sm:py-4 md:gap-12 lg:mx-8 lg:gap-16 lg:px-10'
                    : 'gap-4 p-3 sm:p-4'
                } md:flex-row md:items-center md:justify-between`
              : 'fade-in max-w-3xl space-y-1.5 sm:space-y-2'
          }
        >
          <div className={isInsightsHeader || isUploadHeader ? 'min-w-0 flex-1' : ''}>
            {!isRecommendationsStep && (
              <p
                className={
                  isInsightsHeader || isUploadHeader
                    ? 'mb-2 inline-flex max-w-full items-center rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold leading-relaxed uppercase tracking-[0.08em] text-primary sm:text-[11px]'
                    : 'text-xs font-semibold leading-relaxed uppercase tracking-[0.12em] text-primary sm:text-sm'
                }
              >
                {isInsightsHeader ? step.kicker.replace(' - ', ' • ') : step.kicker}
              </p>
            )}
            <h1
              className={
                isInsightsHeader || isUploadHeader
                  ? 'text-xl font-bold leading-tight text-text sm:text-2xl xl:text-[26px]'
                  : 'text-2xl font-bold leading-tight text-text sm:text-3xl xl:text-[2rem]'
              }
            >
              {step.title}
            </h1>
            <p
              className={
                isInsightsHeader || isUploadHeader
                  ? 'mt-1 text-xs leading-5 text-muted sm:text-sm'
                  : 'max-w-[800px] text-sm leading-6 text-muted sm:text-base'
              }
            >
              {step.description}
            </p>
          </div>

          {isUploadHeader && (
            <div className="flex shrink-0 items-center justify-end">
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 text-xs font-semibold text-text transition-colors hover:bg-primary/10 sm:text-sm"
              >
                <FileText size={16} className="text-primary" />
                View Sample CSV
              </button>
            </div>
          )}

          {isInsightsHeader && (
            <div className="flex flex-col gap-2 md:items-end">
            <div className="flex min-w-0 items-center gap-2">
              <div className="relative min-w-0 flex-1 md:flex-none">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={datePickerOpen}
                  onClick={() => (datePickerOpen ? setDatePickerOpen(false) : openDatePicker())}
                  disabled={!defaultDateRange.start || !defaultDateRange.end}
                  className="inline-flex h-10 w-full min-w-0 items-center justify-center gap-2 rounded-lg border border-border bg-primary/5 px-3 text-xs font-semibold text-text transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm md:w-auto"
                >
                  <CalendarDays size={16} className="shrink-0 text-primary" />
                  <span className="truncate">{rangeLabel || 'Date range unavailable'}</span>
                </button>

                {datePickerOpen && (
                  <div
                    role="dialog"
                    aria-label="Select date range"
                    className="absolute left-0 right-auto top-full z-30 mt-2 w-[min(22rem,calc(100vw-3.5rem))] rounded-xl border border-border bg-white p-4 shadow-xl md:left-auto md:right-0 md:w-[min(22rem,calc(100vw-2rem))]"
                  >
                    <p className="text-sm font-semibold text-text">Choose a date range</p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs font-medium text-muted">
                        Start date
                        <input
                          type="date"
                          aria-label="Start date"
                          value={draftDateRange.start}
                          onChange={(event) => {
                            setDraftDateRange((range) => ({ ...range, start: event.target.value }));
                            setDateRangeError('');
                          }}
                          className="h-10 w-full rounded-lg border border-border bg-background px-2 text-xs text-text"
                        />
                      </label>
                      <label className="space-y-1 text-xs font-medium text-muted">
                        End date
                        <input
                          type="date"
                          aria-label="End date"
                          value={draftDateRange.end}
                          onChange={(event) => {
                            setDraftDateRange((range) => ({ ...range, end: event.target.value }));
                            setDateRangeError('');
                          }}
                          className="h-10 w-full rounded-lg border border-border bg-background px-2 text-xs text-text"
                        />
                      </label>
                    </div>
                    {dateRangeError && (
                      <p role="alert" className="mt-3 text-xs leading-5 text-error">
                        {dateRangeError}
                      </p>
                    )}
                    <div className="mt-4 flex justify-end gap-2">
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => {
                          setDatePickerOpen(false);
                          setDateRangeError('');
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn-primary px-3 py-2 text-xs"
                        onClick={applyDateRange}
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={exportInsights}
                disabled={restoring || !hasAnalysis}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-text transition-colors hover:bg-background disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white sm:text-sm"
              >
                <Download size={16} className="text-primary" />
                Export
              </button>
            </div>
            {(exportError || (hasCsvContent && parsedCsv.error)) && (
              <p role="alert" className="max-w-sm text-xs leading-5 text-error">
                {exportError || parsedCsv.error}
              </p>
            )}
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
              setUploadError(msg);
              setFileInvalid(false);
            }}
            loading={loading}
            onUseSampleData={handleUseSampleData}
          />

          <div className="mx-auto mt-6 w-full max-w-[600px] border-t border-border pt-5">
            <p className="text-sm text-muted">
              {loading
                ? 'Analyzing your data. This may take a moment...'
                : selectedFile
                  ? 'File is ready. You can continue to insights.'
                  : 'No file selected. Upload a CSV to continue.'}
            </p>
          </div>
        </div>
      )}

      {activeStep === 2 && (
        <div className="fade-in space-y-6">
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="rounded-xl border border-border bg-white px-4 py-2 text-sm text-muted">
                  Showing insights for{' '}
                  <span className="font-semibold text-text">
                    {analysisRaw?.file_name || analysisRaw?.filename || selectedFile?.name || 'Uploaded data'}
                  </span>
                </div>
                <button type="button" className="btn-secondary" onClick={() => navigate('/')}>
                  <ArrowLeft size={18} />
                  Back to Upload
                </button>
              </div>

              <KpiCards kpis={filteredKpis} comparisons={comparisonDeltas} />

              <div className="card fade-in rounded-2xl p-5 sm:p-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">Ask AI</p>
                    <h3 className="mt-1 text-lg font-semibold text-text">Chat about this analysis</h3>
                    <p className="mt-1 text-sm text-muted">
                      Ask a question about your results for <span className="font-medium text-text">{selectedMarket}</span>.
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {[
                    'Which market is performing best?',
                    'Where are we spending inefficiently?',
                    'Which campaign should receive more attention?',
                    'What should Maison Allelique consider doing next?',
                  ].map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => handleAskAi(suggestion)}
                      disabled={chatLoading}
                      className="rounded-full border border-border bg-white px-3 py-1.5 text-xs font-medium text-text transition-colors hover:bg-primary/5 disabled:opacity-60"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>

                <div className="mt-4 space-y-3">
                  {chatMessages.length === 0 && !chatLoading && (
                    <div className="rounded-xl border border-dashed border-border bg-background/40 px-4 py-4 text-sm text-muted">
                      Ask about this analysis to get evidence-based guidance.
                    </div>
                  )}

                  {chatMessages.map((msg, index) => (
                    <div
                      key={`${msg.role}-${index}`}
                      className={`rounded-xl px-4 py-3 text-sm ${
                        msg.role === 'user'
                          ? 'ml-auto max-w-[90%] bg-primary text-white'
                          : msg.isError
                            ? 'border border-error/20 bg-error/5 text-error'
                            : 'border border-border bg-white text-text'
                      }`}
                    >
                      {msg.role === 'assistant' && !msg.isError ? (
                        <div className="space-y-2 whitespace-pre-wrap">
                          {String(msg.content)}
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap">{msg.content}</div>
                      )}
                    </div>
                  ))}

                  {chatLoading && (
                    <div className="rounded-xl border border-border bg-white px-4 py-3 text-sm text-muted">
                      AI is thinking...
                    </div>
                  )}
                </div>

                {chatError && !chatLoading && (
                  <p className="mt-3 text-sm text-error">{chatError}</p>
                )}

                <div className="mt-4 flex flex-col gap-3 sm:flex-row">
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
                    placeholder="Ask about this analysis..."
                    className="w-full flex-1 rounded-xl border border-border bg-white px-4 py-3 text-sm text-text outline-none focus:border-primary"
                    disabled={chatLoading}
                  />
                  <button
                    type="button"
                    onClick={() => handleAskAi()}
                    disabled={chatLoading || !chatInput.trim()}
                    className="btn-primary !px-5 !py-3"
                  >
                    {chatLoading ? 'Thinking...' : 'Send'}
                  </button>
                </div>
              </div>

              <ChartsSection
                channelData={filteredChannelData}
                weeklyTrend={filteredTrend}
                bestChannel={filteredBestChannel}
                channelEmptyMessage={channelEmptyMessage}
              />

              <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">
                  Ready for the next step? Get simple actions based on these results.
                </p>
                <button
                  type="button"
                  className="btn-primary relative z-10"
                  onClick={() => navigate('/recommendations')}
                >
                  Next: See AI Recommendations
                  <ArrowRight size={18} />
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {activeStep === 3 && (
        <div className="fade-in">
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
              statuses={recommendationStatusesByScope[analysisScope] ?? {}}
              onStatusChange={(recommendationId, status) =>
                onRecommendationStatusChange(analysisScope, recommendationId, status)
              }
              recommendations={displayRecommendations}
              summary={recommendationsSummary}
              channelData={displayInsights.channelData}
              market={selectedMarket || analysisRaw?.market || ''}
              kpis={filteredKpis || displayInsights?.kpis || {}}
              kicker={step.kicker}
              title={step.title}
              description={step.description}
              loading={loadingRecommendations}
              canApplyAll={recommendations.length > 0}
              onStartOver={handleStartOver}
              error={uploadError}
              onBack={() => navigate('/results')}
            />
          )}
        </div>
      )}
    </main>
  );
}
