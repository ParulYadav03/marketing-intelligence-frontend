import {
  Briefcase,
  Check,
  Download,
  Mail,
  Megaphone,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { exportRecommendations } from '../services/api';
import {
  getAppliedRecommendationIdsFromDb,
  saveRecommendationStateToDb,
} from '../services/supabaseDb';
import { isSupabaseConfigured } from '../services/supabase';
import { mapRecommendationsToExportRows, toCsvString } from '../utils/csvExport';
import {
  getRecommendationIdsForScope,
  scopeRecommendationId,
} from '../utils/recommendationScope';

const filters = ['All', 'High', 'Medium', 'Low'];

const channelIcons = {
  Meta: Megaphone,
  Google: Search,
  Email: Mail,
  LinkedIn: Briefcase,
};

function priorityStyles(priority) {
  if (priority === 'High') return 'bg-red-100 text-red-700 border-red-200';
  if (priority === 'Medium') return 'bg-amber-100 text-amber-700 border-amber-200';
  return 'bg-gray-100 text-gray-600 border-gray-200';
}

function getNumericValue(...values) {
  const value = values.find((candidate) => candidate !== null && candidate !== undefined && candidate !== '');
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getRecommendationId(recommendation) {
  return String(
    recommendation.id ?? recommendation.recommendation_id ?? recommendation.title ?? '',
  );
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

const USER_ID = 'demo-user';
const APPLIED_CACHE_KEY = 'appliedRecommendations:demo-user';

function normalizeAppliedIds(payload) {
  const raw =
    payload?.applied_ids ??
    payload?.appliedIds ??
    payload?.ids ??
    payload?.data ??
    payload?.items ??
    payload;

  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === 'string' || typeof item === 'number') return String(item);
        return String(item?.recommendation_id ?? item?.id ?? item?.rec_id ?? '');
      })
      .filter(Boolean);
  }

  return [];
}

export default function RecommendationsSection({
  recommendations,
  summary,
  channelData = [],
  kicker,
  title,
  description,
  loading = false,
  canApplyAll = true,
  error = '',
  analysisScope = 'legacy',
  onStartOver,
  onBack,
}) {
  const [activeFilter, setActiveFilter] = useState('All');
  const scopedAppliedCacheKey = `${APPLIED_CACHE_KEY}:${encodeURIComponent(analysisScope)}`;
  const [appliedIds, setAppliedIds] = useState(() => {
    try {
      const cached = localStorage.getItem(scopedAppliedCacheKey);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [applyError, setApplyError] = useState('');
  const [applyingIds, setApplyingIds] = useState([]);
  const [applyingAll, setApplyingAll] = useState(false);
  const [exporting, setExporting] = useState('');
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const loadApplied = async () => {
      if (!isSupabaseConfigured) {
        console.error(
          'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars',
        );
        return;
      }

      try {
        const ids = await getAppliedRecommendationIdsFromDb(USER_ID);
        if (!cancelled) {
          const normalized = getRecommendationIdsForScope(
            normalizeAppliedIds(ids),
            analysisScope,
          );
          setAppliedIds(normalized);
          localStorage.setItem(scopedAppliedCacheKey, JSON.stringify(normalized));
        }
      } catch (error) {
        console.warn('Could not load applied recommendations from Supabase, using cache:', error);
        // Keep localStorage cache as backup.
      }
    };

    loadApplied();
    return () => {
      cancelled = true;
    };
  }, [analysisScope, scopedAppliedCacheKey]);

  const filtered = useMemo(() => {
    if (activeFilter === 'All') return recommendations;
    return recommendations.filter((item) => item.priority === activeFilter);
  }, [activeFilter, recommendations]);

  const highCount = summary?.high_count ?? 0;
  const estimatedImpact = summary?.estimated_impact ?? 'Not available';
  const hasPendingRecommendations = recommendations.some(
    (recommendation) =>
      !appliedIds.includes(getRecommendationId(recommendation)) &&
      !applyingIds.includes(getRecommendationId(recommendation)),
  );
  const allRecommendationsApplied =
    recommendations.length > 0 && !hasPendingRecommendations;
  const maxChannelRoi = Math.max(0, ...channelData.map((channel) => getNumericValue(channel.roi) ?? 0));
  const maxChannelSpend = Math.max(
    0,
    ...channelData.map((channel) => getNumericValue(channel.spend) ?? 0),
  );

  const cacheApplied = (recId) => {
    setAppliedIds((prev) => {
      const nextIds = [...new Set([...prev, recId])];
      localStorage.setItem(scopedAppliedCacheKey, JSON.stringify(nextIds));
      return nextIds;
    });
  };

  const handleApply = async (rec) => {
    const recId = getRecommendationId(rec);
    if (appliedIds.includes(recId) || applyingIds.includes(recId)) return false;

    setApplyError('');
    setApplyingIds((ids) => [...ids, recId]);

    try {
      if (!isSupabaseConfigured) {
        throw new Error(
          'Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars',
        );
      }

      await saveRecommendationStateToDb({
        userId: USER_ID,
        recommendationId: scopeRecommendationId(analysisScope, recId),
        status: 'applied',
        recommendation: rec,
      });

      cacheApplied(recId);
      return true;
    } catch (error) {
      console.error('Apply failed:', error);
      // Show real error only when Supabase actually fails.
      setApplyError(error.message || 'Could not save recommendation to Supabase.');
      return false;
    } finally {
      setApplyingIds((ids) => ids.filter((id) => id !== recId));
    }
  };

  const handleApplyAll = async () => {
    const seen = new Set(appliedIds);
    const pending = recommendations.filter((recommendation) => {
      const recId = getRecommendationId(recommendation);
      if (seen.has(recId)) return false;
      seen.add(recId);
      return Boolean(recId);
    });
    if (pending.length === 0 || applyingAll || applyingIds.length > 0 || loading || !canApplyAll) {
      return;
    }

    setApplyError('');
    setApplyingAll(true);
    try {
      for (const recommendation of pending) {
        const applied = await handleApply(recommendation);
        if (!applied) break;
      }
    } finally {
      setApplyingAll(false);
    }
  };

  const toFriendlyExportError = (error) => {
    const status = error?.response?.status;
    const message = String(error?.message || '').toLowerCase();

    if (!navigator.onLine || message.includes('network error') || message.includes('failed to fetch')) {
      return 'No internet connection. Please check your connection and try again.';
    }
    if (status === 404) {
      return 'Export service is not available right now. Please refresh and try again.';
    }
    if (status === 500) {
      return 'Something went wrong while exporting. Please try again in a moment.';
    }
    if (message.includes('no recommendations')) {
      return 'No recommendations to export yet. Please upload a file and run Analyze first.';
    }
    return 'Export failed, try again.';
  };

  const downloadCsv = (rows, filename) => {
    const csv = toCsvString(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleExport = async (status = 'all') => {
    setExportError('');
    setExporting(status);
    const date = new Date().toISOString().slice(0, 10);
    const filename = `marketing-recommendations-${date}.csv`;

    try {
      // Prefer backend export, but fall back to local CSV from displayed recommendations.
      const response = await exportRecommendations({
        format: 'csv',
        status,
        userId: USER_ID,
      });

      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Export backend failed, falling back to local CSV:', error);

      const localRows = mapRecommendationsToExportRows(
        recommendations || [],
        appliedIds,
        status,
        new Date().toISOString(),
      );
      if (localRows.length === 0) {
        if (status === 'applied') {
          setExportError('No applied recommendations to export yet. Apply a recommendation first.');
        } else {
          setExportError('No recommendations to export yet. Please upload a file and run Analyze first.');
        }
        return;
      }

      downloadCsv(localRows, filename);
    } finally {
      setExporting('');
    }
  };

  return (
    <div className="fade-in space-y-6">
      <header className="flex flex-col gap-4 rounded-2xl border border-border bg-white/70 p-3 sm:p-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <p className="mb-2 inline-flex max-w-full items-center rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold leading-relaxed uppercase tracking-[0.08em] text-primary sm:text-[11px]">
            {kicker?.replace(' - ', ' • ')}
          </p>
          <h1 className="text-xl font-bold leading-tight text-text sm:text-2xl xl:text-[26px]">
            {title}
          </h1>
          <p className="mt-1 text-xs leading-5 text-muted sm:text-sm">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:justify-end">
          <button
            type="button"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-text transition-colors hover:bg-background sm:text-sm"
            onClick={() => handleExport('all')}
            disabled={Boolean(exporting) || loading}
          >
            <Download size={16} className="text-primary" />
            {exporting === 'all' ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            type="button"
            className="btn-primary h-10 whitespace-nowrap px-4"
            onClick={handleApplyAll}
            disabled={
              loading ||
              applyingAll ||
              applyingIds.length > 0 ||
              !canApplyAll ||
              !hasPendingRecommendations
            }
          >
            <Sparkles size={16} />
            {applyingAll
              ? 'Applying...'
              : allRecommendationsApplied
                ? 'All Recommendations Applied'
                : 'Apply AI Recommendations'}
          </button>
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
          {error}
        </div>
      )}

      {exportError && (
        <div className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{exportError}</span>
            {exportError.toLowerCase().includes('upload a file') && (
              <button type="button" className="btn-secondary w-full sm:w-auto" onClick={onStartOver}>
                Upload File
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="card p-10 text-center text-sm text-muted">Loading recommendations...</div>
      ) : (
        <>
          <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Sparkles size={24} />
              </div>
              <div>
                <p className="text-sm font-medium text-muted">AI Action Plan</p>
                <h2 className="mt-1 text-xl font-bold text-text">
                  {highCount} High Priority Action{highCount === 1 ? '' : 's'}
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Focus on these first for the biggest improvement.
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-success/20 bg-success/5 px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
                Estimated Impact
              </p>
              <p className="mt-1 text-lg font-bold text-success">{estimatedImpact}</p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              {filters.map((filter) => {
                const isActive = activeFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setActiveFilter(filter)}
                    className={[
                      'rounded-full border px-4 py-2 text-sm font-semibold transition-all duration-150',
                      isActive
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-white text-muted hover:border-primary/30 hover:text-text',
                    ].join(' ')}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn-secondary w-full sm:w-auto"
              onClick={() => handleExport('applied')}
              disabled={Boolean(exporting)}
            >
              <Download size={16} />
              {exporting === 'applied' ? 'Exporting...' : 'Export Applied Only'}
            </button>
          </div>

      {applyError && (
        <div className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
          {applyError}
        </div>
      )}

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div
            role="status"
            className="card border-dashed px-6 py-8 text-center"
          >
            <h3 className="text-base font-semibold text-text">
              {activeFilter === 'All'
                ? 'No recommendations available'
                : `No ${activeFilter.toLowerCase()}-priority recommendations`}
            </h3>
            <p className="mt-1 text-sm text-muted">
              {activeFilter === 'All'
                ? 'No recommendations are available yet. Upload your data and run Analyze to get recommendations.'
                : `There are no ${activeFilter.toLowerCase()}-priority recommendations right now. Try another priority filter to see available recommendations.`}
            </p>
            {activeFilter !== 'All' && (
              <button
                type="button"
                className="btn-secondary mt-4"
                onClick={() => setActiveFilter('All')}
              >
                Show all recommendations
              </button>
            )}
          </div>
        ) : filtered.map((item, index) => {
          const ChannelIcon = channelIcons[item.channel] || Megaphone;
          const recId = getRecommendationId(item);
          const isApplied = appliedIds.includes(recId);
          const channelMetrics = channelData.find(
            (channel) => channel.channel?.toLowerCase() === item.channel?.toLowerCase(),
          );
          const roi = getNumericValue(item.roi, channelMetrics?.roi);
          const spend = getNumericValue(
            item.current_spend,
            item.currentSpend,
            item.spend,
            channelMetrics?.spend,
          );
          const estimatedImpact =
            item.estimated_impact ??
            item.estimatedImpact ??
            item.impact ??
            'Not available';
          const financialImpact = String(estimatedImpact).match(/^([+-]?\$[\d,.]+)\s+(.+)$/);
          const roiProgress =
            maxChannelRoi > 0 && roi !== null
              ? Math.min((roi / maxChannelRoi) * 100, 100)
              : 0;
          const spendProgress =
            maxChannelSpend > 0 && spend !== null
              ? Math.min((spend / maxChannelSpend) * 100, 100)
              : 0;
          const reason = item.reason ?? item.why ?? item.description;

          return (
            <article
              key={item.id}
              className={[
                'card fade-in grid grid-cols-[40px_minmax(0,1fr)] gap-x-3 gap-y-3 rounded-[10px] p-4 transition-all duration-200 lg:grid-cols-[36px_minmax(0,1fr)_92px] lg:gap-x-[14px] lg:gap-y-1 lg:px-[18px] lg:py-4',
                isApplied ? 'border-success/30 bg-success/5' : 'bg-white',
              ].join(' ')}
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <div className="row-span-2 flex h-10 w-10 items-center justify-center self-start rounded-lg bg-primary/10 text-primary lg:h-9 lg:w-9">
                <ChannelIcon size={20} strokeWidth={1.8} />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold leading-5 text-text">{item.title}</h3>
                  <span className="rounded-md border border-border bg-background px-2 py-0.5 text-xs font-medium text-muted">
                    {item.channel}
                  </span>
                </div>

                <div className="mt-2 grid max-w-[576px] grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg bg-background px-2.5 py-1">
                    <p className="text-xs leading-4 text-muted">ROI</p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p className="text-sm font-bold leading-5 text-text">
                        {roi === null ? '—' : `${roi.toFixed(2)}%`}
                      </p>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                        <div
                          className="h-full rounded-full bg-success/40"
                          style={{ width: `${roiProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-background px-2.5 py-1">
                    <p className="text-xs leading-4 text-muted">Current Spend</p>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p className="text-sm font-bold leading-5 text-text">
                        {spend === null ? '—' : formatCurrency(spend)}
                      </p>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                        <div
                          className="h-full rounded-full bg-success/40"
                          style={{ width: `${spendProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-background px-2.5 py-1">
                    <p className="text-xs leading-4 text-muted">Estimated Impact</p>
                    <p className="mt-0.5 flex min-w-0 items-baseline gap-1 leading-5">
                      <span className="whitespace-nowrap text-sm font-bold text-text">
                        {financialImpact?.[1] ?? estimatedImpact}
                      </span>
                      {financialImpact && (
                        <span className="truncate text-xs text-text">{financialImpact[2]}</span>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              <div className="row-span-2 flex min-w-0 flex-col items-start justify-between gap-2 lg:items-end">
                <div className="text-left lg:text-right">
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${priorityStyles(
                      item.priority,
                    )}`}
                  >
                    {item.priority}
                  </span>
                  <p className="mt-1 text-xs text-muted">
                    Effort: <span className="font-medium text-text">{item.effort}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleApply(item)}
                  disabled={isApplied || applyingAll || applyingIds.includes(recId)}
                  className={[
                    'inline-flex min-w-[90px] items-center justify-center gap-1 rounded-lg border px-3 py-1 text-sm font-semibold transition-all duration-150',
                    isApplied
                      ? 'border-success/30 bg-success/10 text-success'
                      : 'border-primary/40 bg-white text-primary hover:bg-primary/5 hover:shadow-sm',
                  ].join(' ')}
                >
                  {isApplied ? <Check size={14} /> : null}
                  {isApplied ? 'Applied' : applyingIds.includes(recId) ? 'Applying...' : 'Apply'}
                </button>
              </div>

              {reason && (
                <p className="col-span-2 text-[11px] leading-4 text-text lg:col-start-2 lg:col-end-4">
                  <span className="font-semibold">Why this matters: </span>
                  {reason}
                </p>
              )}
            </article>
          );
        })}
      </div>

      <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
        <button type="button" className="btn-secondary w-full sm:w-auto" onClick={onBack}>
          Back to Insights
        </button>
        <button type="button" className="btn-primary w-full sm:w-auto" onClick={onStartOver}>
          <RotateCcw size={18} />
          New Upload / Clear
        </button>
          </div>
        </>
      )}
    </div>
  );
}
