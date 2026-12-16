import {
  Briefcase,
  Check,
  Clock3,
  Download,
  Mail,
  Megaphone,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toCsvString } from '../utils/csvExport';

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

function normalizeStatus(status) {
  if (status === 'applied' || status === 'approved') return 'approved';
  if (status === 'rejected') return 'rejected';
  if (status === 'later') return 'later';
  return 'pending';
}

function statusBadge(status) {
  if (status === 'approved') return { label: 'Approved', className: 'border-green-200 bg-green-100 text-green-700' };
  if (status === 'rejected') return { label: 'Rejected', className: 'border-red-200 bg-red-100 text-red-700' };
  if (status === 'later') return { label: 'Later', className: 'border-yellow-200 bg-yellow-100 text-yellow-700' };
  return { label: 'Pending', className: 'border-border bg-background text-muted' };
}

function csvSafe(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

export default function RecommendationsSection({
  recommendations = [],
  summary,
  channelData = [],
  market = '',
  kpis = {},
  kicker,
  title,
  description,
  loading = false,
  canApplyAll = true,
  error = '',
  statuses = {},
  onStatusChange = () => {},
  onStartOver,
  onBack,
}) {
  const [activeFilter, setActiveFilter] = useState('All');
  const [exportError, setExportError] = useState('');

  const filtered = useMemo(() => {
    if (activeFilter === 'All') return recommendations;
    return recommendations.filter((item) => item.priority === activeFilter);
  }, [activeFilter, recommendations]);

  const highCount = summary?.high_count ?? 0;
  const estimatedImpact = summary?.estimated_impact ?? 'Not available';
  const statusCounts = useMemo(
    () =>
      recommendations.reduce(
        (counts, recommendation) => {
          const status = normalizeStatus(statuses[getRecommendationId(recommendation)]);
          if (status === 'approved') counts.approved += 1;
          else if (status === 'rejected') counts.rejected += 1;
          else if (status === 'later') counts.later += 1;
          else counts.pending += 1;
          return counts;
        },
        { approved: 0, rejected: 0, later: 0, pending: 0 },
      ),
    [recommendations, statuses],
  );
  const hasPendingRecommendations = statusCounts.pending > 0;
  const allRecommendationsReviewed = recommendations.length > 0 && statusCounts.pending === 0;
  const maxChannelRoi = Math.max(0, ...channelData.map((channel) => getNumericValue(channel.roi) ?? 0));
  const maxChannelSpend = Math.max(0, ...channelData.map((channel) => getNumericValue(channel.spend) ?? 0));

  const handleStatusChange = (rec, status) => {
    const recId = getRecommendationId(rec);
    if (!recId || loading) return;
    const current = normalizeStatus(statuses[recId]);
    if (current !== 'pending') return; // keep one-time decision to avoid breaking existing apply flow
    onStatusChange(recId, status);
    setExportError('');
  };

  const handleApproveAll = () => {
    if (loading || !canApplyAll) return;
    recommendations.forEach((recommendation) => {
      const recId = getRecommendationId(recommendation);
      if (recId && normalizeStatus(statuses[recId]) === 'pending') onStatusChange(recId, 'approved');
    });
  };

  const handleExport = () => {
    setExportError('');
    try {
      if (!recommendations || recommendations.length === 0) {
        setExportError('No recommendations are available to export.');
        return;
      }

      const date = new Date().toISOString().slice(0, 10);
      const safeMarket = String(market || 'Unknown-Market').trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '') || 'Unknown-Market';
      const filename = `Maison-Allelique-Analysis-${safeMarket}-${date}.csv`;

      const headers = [
        'Market',
        'KPI Revenue',
        'KPI Spend',
        'KPI ROI',
        'KPI Conversions',
        'KPI CTR',
        'KPI CPA',
        'Recommendation Title',
        'Channel',
        'Priority',
        'Effort',
        'Status',
        'Estimated Impact',
        'Reason',
      ];

      const rows = recommendations.map((item) => {
        const recId = getRecommendationId(item);
        const status = normalizeStatus(statuses[recId]);
        const statusLabel = status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : status === 'later' ? 'Later' : 'Pending';
        const channelMetrics = channelData.find(
          (channel) => channel.channel?.toLowerCase() === item.channel?.toLowerCase(),
        );
        const estimatedImpact = item.estimated_impact ?? item.estimatedImpact ?? item.impact ?? '';
        const reason = item.reason ?? item.why ?? item.description ?? '';
        return {
          Market: csvSafe(market || ''),
          'KPI Revenue': csvSafe(kpis?.revenue ?? ''),
          'KPI Spend': csvSafe(kpis?.spend ?? ''),
          'KPI ROI': csvSafe(kpis?.roi ?? ''),
          'KPI Conversions': csvSafe(kpis?.conversions ?? ''),
          'KPI CTR': csvSafe(kpis?.ctr ?? ''),
          'KPI CPA': csvSafe(kpis?.cpa ?? ''),
          'Recommendation Title': csvSafe(item.title ?? item.action ?? ''),
          Channel: csvSafe(item.channel ?? channelMetrics?.channel ?? ''),
          Priority: csvSafe(item.priority ?? ''),
          Effort: csvSafe(item.effort ?? ''),
          Status: statusLabel,
          'Estimated Impact': csvSafe(estimatedImpact),
          Reason: csvSafe(reason),
        };
      });

      const csv = toCsvString(rows, headers);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Recommendation export failed:', err);
      setExportError('Export failed, try again.');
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
            onClick={handleExport}
            disabled={loading}
          >
            <Download size={16} className="text-primary" />
            Export CSV
          </button>
          <button
            type="button"
            className="btn-primary h-10 whitespace-nowrap px-4"
            onClick={handleApproveAll}
            disabled={loading || !canApplyAll || !hasPendingRecommendations}
          >
            <Sparkles size={16} />
            {allRecommendationsReviewed ? 'All Recommendations Reviewed' : 'Approve All Pending'}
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
          {exportError}
        </div>
      )}

      {loading ? (
        <div className="card p-10 text-center text-sm text-muted">Loading recommendations...</div>
      ) : (
        <>
          <div
            role="status"
            aria-label="Recommendation status summary"
            data-testid="recommendation-summary"
            className="card flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 text-sm font-medium text-text"
          >
            <span>Total: {recommendations.length}</span>
            <span>Approved: {statusCounts.approved}</span>
            <span>Rejected: {statusCounts.rejected}</span>
            <span>Later: {statusCounts.later}</span>
            <span>Pending: {statusCounts.pending}</span>
          </div>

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
                Impact guidance
              </p>
              <p className="mt-1 text-lg font-bold text-success">{estimatedImpact}</p>
            </div>
          </div>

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
          const status = normalizeStatus(statuses[recId]);
          const badge = statusBadge(status);
          const isApproved = status === 'approved';
          const isRejected = status === 'rejected';
          const isLater = status === 'later';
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
                'card fade-in grid grid-cols-[40px_minmax(0,1fr)] gap-x-3 gap-y-3 rounded-[10px] p-4 transition-all duration-200 lg:grid-cols-[36px_minmax(0,1fr)_220px] lg:gap-x-[14px] lg:gap-y-1 lg:px-[18px] lg:py-4',
                isApproved
                  ? 'border-green-200 bg-green-50/60'
                  : isRejected
                    ? 'border-red-200 bg-red-50/60'
                    : isLater
                      ? 'border-yellow-200 bg-yellow-50/60'
                      : 'bg-white',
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
                  <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${badge.className}`}>
                    {badge.label}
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

                <div className="flex w-full flex-wrap gap-2 lg:flex-col lg:items-end">
                  <button
                    type="button"
                    onClick={() => handleStatusChange(item, 'approved')}
                    disabled={status !== 'pending' || loading}
                    className={[
                      'inline-flex min-w-[92px] items-center justify-center gap-1 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-70',
                      isApproved
                        ? 'border-green-300 bg-green-100 text-green-700'
                        : 'border-green-200 bg-white text-green-700 hover:bg-green-50',
                    ].join(' ')}
                  >
                    {isApproved ? <Check size={14} /> : null}
                    {isApproved ? 'Approved' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange(item, 'rejected')}
                    disabled={status !== 'pending' || loading}
                    className={[
                      'inline-flex min-w-[92px] items-center justify-center gap-1 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-70',
                      isRejected
                        ? 'border-red-300 bg-red-100 text-red-700'
                        : 'border-red-200 bg-white text-red-700 hover:bg-red-50',
                    ].join(' ')}
                  >
                    {isRejected ? <X size={14} /> : null}
                    {isRejected ? 'Rejected' : 'Reject'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange(item, 'later')}
                    disabled={status !== 'pending' || loading}
                    className={[
                      'inline-flex min-w-[92px] items-center justify-center gap-1 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-70',
                      isLater
                        ? 'border-yellow-300 bg-yellow-100 text-yellow-800'
                        : 'border-yellow-200 bg-white text-yellow-700 hover:bg-yellow-50',
                    ].join(' ')}
                  >
                    {isLater ? <Clock3 size={14} /> : null}
                    {isLater ? 'Later' : 'Later'}
                  </button>
                </div>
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
          Start New Analysis
        </button>
      </div>
        </>
      )}
    </div>
  );
}
