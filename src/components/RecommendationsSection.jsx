import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Briefcase,
  Calculator,
  Check,
  Compass,
  Clock3,
  CircleDollarSign,
  Download,
  Gift,
  Heart,
  Mail,
  Megaphone,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TriangleAlert,
  TrendingUp,
  UsersRound,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toCsvString } from '../utils/csvExport';

const statusFilters = ['All', 'Pending', 'Approved', 'Rejected'];

const channelIcons = {
  Meta: Megaphone,
  Google: Search,
  Email: Mail,
  LinkedIn: Briefcase,
};

function priorityStyles(priority) {
  if (priority === 'High') return 'border-[#EAD5AD] bg-[#FAF0DC] text-[#795A2A]';
  if (priority === 'Medium') return 'border-[#E7DEDA] bg-[#F3EEEA] text-[#655B56]';
  return 'border-[#DDE7E0] bg-[#F0F5F1] text-[#486452]';
}

function getNumericValue(...values) {
  const value = values.find((candidate) => candidate !== null && candidate !== undefined && candidate !== '');
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function stableRecommendationFallback(recommendation) {
  const parts = [
    recommendation?.title,
    recommendation?.action,
    recommendation?.channel,
    recommendation?.priority,
    recommendation?.description,
    recommendation?.reason,
  ]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean);
  return parts.join('||');
}

function getRecommendationId(recommendation, index = 0) {
  const explicit = recommendation?.id ?? recommendation?.recommendation_id;
  if (explicit !== null && explicit !== undefined && String(explicit).trim()) {
    return String(explicit).trim();
  }
  const fallback = stableRecommendationFallback(recommendation);
  if (fallback) return `rec-fallback::${fallback}`;
  return `rec-fallback::row-${index + 1}`;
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
  if (status === 'approved') return { label: 'Approved', className: 'border-[#CFE0D6] bg-[#E6F0E9] text-[#315D4A]' };
  if (status === 'rejected') return { label: 'Rejected', className: 'border-[#E8C9C5] bg-[#F9E6E3] text-[#8F3E35]' };
  if (status === 'later') return { label: 'Later', className: 'border-[#EAD5AD] bg-[#FAF0DC] text-[#795A2A]' };
  return { label: 'Pending Review', className: 'border-[#EAD5AD] bg-[#FAF0DC] text-[#795A2A]' };
}

function csvSafe(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

function IcpDetail({ icon: Icon, label, value }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[#DDE7E0] bg-gradient-to-r from-[#F2F7F3] to-white px-2 py-1.5">
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#E4EEE7] text-[#416A54]">
        <Icon size={12} aria-hidden="true" />
      </span>
      <span className="shrink-0 text-[8px] font-semibold uppercase tracking-wide text-[#416A54]">{label}</span>
      <span className="min-w-0 flex-1 truncate text-[9px] text-[#343832]" title={value}>{value}</span>
    </div>
  );
}

function compactIcpText(value, maxWords, fallback) {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!text || /strategic hypothesis|not measured|not available|not directly measured/i.test(text)) {
    return fallback;
  }
  return text.split(' ').slice(0, maxWords).join(' ').replace(/[.,;:]+$/, '');
}

function getMotivationTags(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || /strategic hypothesis|not measured|not available|not directly measured/i.test(text)) {
    return [];
  }
  const stopWords = new Set(['and', 'or', 'of', 'for', 'in', 'via', 'to']);
  return [...new Set(
    text
      .split(/[|,;/]+|\s+and\s+|&/i)
      .map((tag) =>
        tag
          .replace(/[.!?]/g, '')
          .split(/\s+/)
          .filter((word) => word && !stopWords.has(word.toLowerCase()))
          .slice(0, 2)
          .join(' '),
      )
      .filter(Boolean),
  )].slice(0, 3);
}

function compactBehaviour(value, bestChannels) {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!text || /strategic hypothesis|not measured|not available|not directly measured/i.test(text)) {
    const channelNames = bestChannels
      .map((channel) => channel?.channel)
      .filter((channel) => typeof channel === 'string' && channel.trim())
      .slice(0, 3);
    return channelNames.length
      ? `Based on top channels: ${channelNames.join(' + ')}`.split(' ').slice(0, 12).join(' ')
      : 'Behaviour not measured';
  }
  return text.split(' ').slice(0, 12).join(' ').replace(/[.,;:]+$/, '');
}

function compactChannelMetric(channel, channelMetrics) {
  const roi = getNumericValue(channelMetrics?.roi);
  if (roi !== null) return `ROI ${roi.toFixed(0)}%`;

  const revenue = getNumericValue(channelMetrics?.revenue);
  if (revenue !== null) {
    return `Revenue ${Math.round(revenue).toLocaleString('en-US')}`;
  }

  const conversions = getNumericValue(channelMetrics?.conversions);
  if (conversions !== null) {
    return `${Math.round(conversions).toLocaleString('en-US')} conv`;
  }

  const why = typeof channel?.why === 'string' ? channel.why : '';
  const roiMatch = why.match(/\bROI\s*:?\s*([\d,.]+)\s*(%?)/i);
  if (roiMatch) return `ROI ${roiMatch[1]}${roiMatch[2] || '%'}`;
  const revenueMatch = why.match(/\bRevenue\s*:?\s*\$?([\d,.]+)/i);
  if (revenueMatch) return `Revenue ${revenueMatch[1]}`;
  const conversionsMatch = why.match(/\b([\d,.]+)\s*(?:conversions?|conv)\b/i);
  return conversionsMatch ? `${conversionsMatch[1]} conv` : 'Metric unavailable';
}

function BudgetSimulator({ market, simulatorData }) {
  const [budgetAdjustment, setBudgetAdjustment] = useState(0);
  const currentSpend = getNumericValue(simulatorData?.spend);
  const currentRevenue = getNumericValue(simulatorData?.revenue);
  const hasData = currentSpend !== null && currentSpend > 0 && currentRevenue !== null && currentRevenue >= 0;

  if (!simulatorData) {
    return (
      <div className="mt-3 rounded-lg border border-dashed border-[#E8DDBF] bg-[#FBF8F0] px-3 py-4 text-[11px] leading-5 text-[#6A5A39]" role="status">
        Upload dataset to use simulator
      </div>
    );
  }

  if (!hasData) {
    return (
      <div className="mt-3 rounded-lg border border-dashed border-[#E8DDBF] bg-[#FBF8F0] px-3 py-4 text-[11px] leading-5 text-[#6A5A39]" role="status">
        Spend and revenue data are required for this market's simulator.
      </div>
    );
  }

  const multiplier = budgetAdjustment / 100;
  const projectedSpend = currentSpend * (1 + multiplier);
  const projectedRevenue = currentRevenue * (1 + multiplier * 0.8);
  const currentRoi = getNumericValue(simulatorData?.roi) ?? ((currentRevenue - currentSpend) / currentSpend) * 100;
  const projectedRoi = ((projectedRevenue - projectedSpend) / projectedSpend) * 100;
  const adjustmentLabel = `${budgetAdjustment > 0 ? '+' : ''}${budgetAdjustment}%`;

  return (
    <div className="mt-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="budget-adjustment" className="text-[10px] font-medium text-[#464940]">
          Adjust {market} campaign spend
        </label>
        <output htmlFor="budget-adjustment" className="rounded-full bg-[#F3EEE3] px-2 py-0.5 text-[10px] font-semibold text-[#715A2F]">
          {adjustmentLabel}
        </output>
      </div>
      <input
        id="budget-adjustment"
        aria-label="Budget adjustment"
        type="range"
        min="-30"
        max="50"
        step="1"
        value={budgetAdjustment}
        onChange={(event) => setBudgetAdjustment(Number(event.target.value))}
        className="h-2 w-full cursor-pointer accent-[#A8874D]"
      />
      <div className="-mt-2 flex justify-between text-[9px] text-[#777B75]">
        <span>-30%</span>
        <span>Current 0%</span>
        <span>+50%</span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
        {[
          { label: 'Current Spend', value: currentSpend, Icon: Banknote },
          { label: 'Projected Spend', value: projectedSpend, Icon: ArrowUpRight },
          { label: 'Projected Revenue', value: projectedRevenue, Icon: CircleDollarSign },
        ].map(({ label, value, Icon }) => (
          <div key={label} className="min-w-0 rounded-xl border border-[#E7E1D2] bg-white px-2.5 py-2.5 shadow-[0_1px_2px_rgba(28,36,32,0.03)]">
            <div className="mb-1.5 flex items-center gap-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#F5F1E8] text-[#927A4C]">
                <Icon size={13} aria-hidden="true" />
              </span>
              <span className="text-[9px] font-medium leading-3 text-[#777B75]">{label}</span>
            </div>
            <span className="block truncate text-[13px] font-semibold text-[#252A25]">{formatCurrency(value)}</span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-lg bg-[#F5F3EC] px-3 py-2 text-[10px]">
        <span className="flex items-center gap-1.5 text-[#62685F]"><TrendingUp size={12} />Current ROI</span>
        <span className="font-semibold text-[#343B34]">{currentRoi.toFixed(2)}%</span>
      </div>
      <div className="flex items-center justify-between rounded-lg border border-[#DDE7E0] bg-[#F3F8F5] px-3 py-2 text-[10px]">
        <span className="flex items-center gap-1.5 text-[#526056]"><Target size={12} />Projected ROI</span>
        <span className="font-semibold text-[#315D4A]">{projectedRoi.toFixed(2)}%</span>
      </div>

      {budgetAdjustment > 30 ? (
        <div className="flex items-start gap-1.5 rounded-lg border border-[#E8C9C5] bg-[#FFF2F1] px-3 py-2 text-[10px] leading-4 text-[#8F3E35]" role="alert">
          <TriangleAlert size={13} className="mt-0.5 shrink-0" />
          <span>High spend may dilute premium positioning - increase slowly</span>
        </div>
      ) : budgetAdjustment < 0 ? (
        <div className="flex items-start gap-1.5 rounded-lg border border-[#E8DDBF] bg-[#FBF7EC] px-3 py-2 text-[10px] leading-4 text-[#795A2A]" role="status">
          <TriangleAlert size={13} className="mt-0.5 shrink-0" />
          <span>Lower spend may reduce visibility in this market</span>
        </div>
      ) : null}
    </div>
  );
}

export default function RecommendationsSection({
  recommendations = [],
  channelData = [],
  market = '',
  marketIcpData = null,
  marketIcpLoading = false,
  marketIcpError = '',
  simulatorData = null,
  kpis = {},
  title,
  loading = false,
  canApplyAll = true,
  error = '',
  statusError = '',
  statuses = {},
  onStatusChange = () => {},
  onStartOver,
  onBack,
  fileName = 'Uploaded data',
  onSaveHistory,
  chatOpen = false,
  onChatOpenChange = () => {},
  chatMessages = [],
  chatInput = '',
  chatLoading = false,
  chatError = '',
  onChatInputChange = () => {},
  onAskAi = () => {},
}) {
  const [activeFilter, setActiveFilter] = useState('All');
  const [exportError, setExportError] = useState('');
  const [statusSaveError, setStatusSaveError] = useState('');
  const [savingStatuses, setSavingStatuses] = useState({});
  const [historySaved, setHistorySaved] = useState(false);
  const [strategyToolOpen, setStrategyToolOpen] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024,
  );

  const filtered = useMemo(() => {
    if (activeFilter === 'All') return recommendations;
    const expectedStatus = activeFilter.toLowerCase();
    return recommendations.filter((item, index) => {
      const status = normalizeStatus(statuses[getRecommendationId(item, index)]);
      return expectedStatus === 'pending'
        ? status === 'pending' || status === 'later'
        : status === expectedStatus;
    });
  }, [activeFilter, recommendations, statuses]);

  const statusCounts = useMemo(
    () =>
      recommendations.reduce(
        (counts, recommendation, index) => {
          const status = normalizeStatus(statuses[getRecommendationId(recommendation, index)]);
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

  const handleStatusChange = async (rec, status, index = 0) => {
    const recId = getRecommendationId(rec, index);
    if (!recId || loading || savingStatuses[recId]) return;
    const current = normalizeStatus(statuses[recId]);
    if (current !== 'pending') return; // keep one-time decision to avoid breaking existing apply flow
    setSavingStatuses((previous) => ({ ...previous, [recId]: true }));
    setStatusSaveError('');
    try {
      await onStatusChange(recId, status, rec);
      setExportError('');
    } catch (saveError) {
      console.error('Recommendation status save failed:', saveError);
      setStatusSaveError(saveError.message || 'Could not save recommendation decision.');
    } finally {
      setSavingStatuses((previous) => {
        const next = { ...previous };
        delete next[recId];
        return next;
      });
    }
  };

  const handleApproveAll = () => {
    if (loading || !canApplyAll) return;
    recommendations.forEach((recommendation, index) => {
      const recId = getRecommendationId(recommendation, index);
      if (recId && normalizeStatus(statuses[recId]) === 'pending') {
        void handleStatusChange(recommendation, 'approved', index);
      }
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

  const pendingReviewCount = statusCounts.pending + statusCounts.later;
  const getFilterCount = (filter) => {
    if (filter === 'All') return recommendations.length;
    if (filter === 'Pending') return pendingReviewCount;
    if (filter === 'Approved') return statusCounts.approved;
    return statusCounts.rejected;
  };
  const handleSaveHistory = () => {
    onSaveHistory?.();
    setHistorySaved(true);
  };
  const icpWho = marketIcpData?.who || {};
  const bestChannels = Array.isArray(marketIcpData?.best_channels)
    ? marketIcpData.best_channels.slice(0, 3)
    : [];
  const coreAudience = compactIcpText(icpWho.age_band, 6, 'Age not measured');
  const motivationTags = getMotivationTags(icpWho.motivation);
  const occasion = compactIcpText(icpWho.occasion, 2, 'Not measured');
  const evidence = compactIcpText(icpWho.evidence, 8, 'Evidence unavailable');
  const behaviour = compactBehaviour(marketIcpData?.behaviour, bestChannels);
  const channelLines = bestChannels.map((channel) => {
    const channelName = typeof channel.channel === 'string' ? channel.channel : '';
    const channelMetrics = channelData.find(
      (item) => item.channel?.toLowerCase() === channelName.toLowerCase(),
    );
    return {
      channel: channelName || 'Channel',
      metric: compactChannelMetric(channel, channelMetrics),
    };
  });
  const luxuryGuardrails = Array.isArray(marketIcpData?.what_not_to_do)
    ? marketIcpData.what_not_to_do
        .slice(0, 3)
        .map((action) => compactIcpText(action, 8, 'Guardrail unavailable'))
    : [];

  return (
    <div className={`${chatOpen ? '' : 'fade-in '}space-y-3.5`}>
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          <h1
            className="text-[32px] leading-[1.15] font-normal tracking-[-0.02em] text-[#1C1C1C]"
            style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}
          >
            {title} - {market}
          </h1>
          <p className="mt-1 text-[13px] leading-5 text-[#555650]">
            Market-specific actionable intelligence grounded in{' '}
            <span className="font-medium text-[#383B37]">{fileName}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
          {!strategyToolOpen && (
            <button
              type="button"
              onClick={() => setStrategyToolOpen(true)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[12px] font-medium text-[#30332F] shadow-[0_1px_2px_rgba(28,36,32,0.04)] transition-colors hover:bg-[#F8F7F4]"
            >
              <SlidersHorizontal size={14} className="text-[#9A7B3F]" />
              Strategy Tool (Show)
            </button>
          )}
          {!chatOpen && (
            <button
              type="button"
              onClick={() => onChatOpenChange(true)}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[12px] font-medium text-[#30332F] shadow-[0_1px_2px_rgba(28,36,32,0.04)] transition-colors hover:bg-[#F8F7F4]"
            >
              <Sparkles size={15} className="text-[#B9975B]" />
              Ask AMIA (Chat Closed)
            </button>
          )}
          <button
            type="button"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#123B30] px-3.5 text-[12px] font-medium text-white shadow-sm transition-colors hover:bg-[#1B4D3E] disabled:opacity-55"
            onClick={handleExport}
            disabled={loading}
          >
            <Download size={14} className="text-[#E7D7B3]" />
            Export Decisions (CSV)
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-error/20 bg-error/5 px-4 py-2.5 text-sm text-error">
          {error}
        </div>
      )}

      {(statusError || statusSaveError) && (
        <div role="alert" className="rounded-lg border border-error/20 bg-error/5 px-4 py-2.5 text-sm text-error">
          {statusSaveError || statusError}
        </div>
      )}

      {exportError && (
        <div role="alert" className="rounded-lg border border-error/20 bg-error/5 px-4 py-2.5 text-sm text-error">
          {exportError}
        </div>
      )}

      <div
        data-testid="recommendation-layout"
        className={`grid min-w-0 items-start gap-3 ${strategyToolOpen ? 'lg:grid-cols-[minmax(0,1fr)_352px]' : 'grid-cols-1'}`}
      >
        <div className="min-w-0 space-y-3">
          {loading ? (
            <div role="status" className="card rounded-xl p-8 text-center text-sm text-muted">Loading recommendations...</div>
          ) : (
            <>
          <div
            role="status"
            aria-label="Recommendation status summary"
            data-testid="recommendation-summary"
            className="card flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-2"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className="text-[12px] font-semibold text-[#252925]">Decision Summary:</span>
              <span className="text-[12px] font-semibold text-[#252925]">{recommendations.length} Total Actions</span>
              <span className="rounded-full bg-[#E6F0E9] px-2 py-1 text-[10px] font-medium text-[#315D4A]">
                ✓ {statusCounts.approved} Approved
              </span>
              <span className="rounded-full bg-[#FAF0DC] px-2 py-1 text-[10px] font-medium text-[#795A2A]">
                ◷ {pendingReviewCount} Pending Review
              </span>
              <span className="rounded-full bg-[#F9E6E3] px-2 py-1 text-[10px] font-medium text-[#8F3E35]">
                × {statusCounts.rejected} Rejected
              </span>
              <button
                type="button"
                onClick={handleApproveAll}
                disabled={loading || !canApplyAll || !hasPendingRecommendations}
                className="rounded-md px-2 py-1 text-[10px] font-medium text-[#315D4A] transition-colors hover:bg-[#F0F5F1] disabled:opacity-50"
              >
                {allRecommendationsReviewed ? 'All Reviewed' : 'Approve All'}
              </button>
              <span className="sr-only">Total: {recommendations.length}</span>
              <span className="sr-only">Approved: {statusCounts.approved}</span>
              <span className="sr-only">Rejected: {statusCounts.rejected}</span>
              <span className="sr-only">Later: {statusCounts.later}</span>
              <span className="sr-only">Pending: {statusCounts.pending}</span>
            </div>
            <div className="flex shrink-0 items-center rounded-lg bg-[#F3F2EF] p-0.5">
              {statusFilters.map((filter) => {
                const isActive = activeFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveFilter(filter)}
                    className={`rounded-md px-2.5 py-1.5 text-[10px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#17201C] text-white shadow-sm'
                        : 'text-[#555A54] hover:bg-white/70'
                    }`}
                  >
                    {filter} ({getFilterCount(filter)})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            {filtered.length === 0 ? (
              <div role="status" className="card rounded-xl border-dashed px-6 py-8 text-center">
                <h3 className="text-sm font-semibold text-[#252925]">
                  {activeFilter === 'All' ? 'No recommendations available' : `No ${activeFilter.toLowerCase()} recommendations`}
                </h3>
                <p className="mt-1 text-xs text-[#737871]">
                  {activeFilter === 'All'
                    ? 'Run an analysis to receive evidence-based recommendations.'
                    : `No recommendations are currently marked ${activeFilter.toLowerCase()}.`}
                </p>
                {activeFilter !== 'All' && (
                  <button type="button" className="btn-secondary mt-3 text-xs" onClick={() => setActiveFilter('All')}>
                    Show all recommendations
                  </button>
                )}
              </div>
            ) : filtered.map((item, filteredIndex) => {
              const originalIndex = recommendations.indexOf(item);
              const index = originalIndex >= 0 ? originalIndex : filteredIndex;
              const ChannelIcon = channelIcons[item.channel] || Megaphone;
              const recId = getRecommendationId(item, index);
              const status = normalizeStatus(statuses[recId]);
              const badge = statusBadge(status);
              const isApproved = status === 'approved';
              const isRejected = status === 'rejected';
              const isLater = status === 'later';
              const channelMetrics = channelData.find(
                (channel) => channel.channel?.toLowerCase() === item.channel?.toLowerCase(),
              );
              const roi = getNumericValue(item.roi, channelMetrics?.roi);
              const spend = getNumericValue(item.current_spend, item.currentSpend, item.spend, channelMetrics?.spend);
              const conversions = getNumericValue(item.conversions, item.total_conversions, channelMetrics?.conversions);
              const targetRoi = item.target_projected_roi ?? item.targetProjectedRoi ?? item.projected_roi ?? item.projectedRoi;
              const segment = item.audience ?? item.segment ?? item.category ?? item.audience_segment;
              const channelLabel = `${item.channel || 'Marketing'}${segment ? ` • ${segment}` : ''}`;
              const reason = item.reason ?? item.why ?? item.description ?? item.rationale;
              const impact = item.estimated_impact ?? item.estimatedImpact ?? item.impact;
              const isReviewed = isApproved || isRejected;

              return (
                <article
                  key={recId}
                  data-testid="recommendation-card"
                  className={`card grid min-w-0 grid-cols-1 gap-3 rounded-xl border-l-4 px-3.5 py-3 transition-colors sm:px-4 ${
                    isApproved
                      ? 'border-l-[#426D5A]'
                      : isRejected
                        ? 'border-l-[#B45A50]'
                        : isLater
                          ? 'border-l-[#C9A96E]'
                          : 'border-l-[#C9A96E]'
                  }`}
                  style={{ animationDelay: `${filteredIndex * 50}ms` }}
                >
                  <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${priorityStyles(item.priority)}`}>
                        <Sparkles size={10} />
                        {item.priority || 'Standard'} Priority
                      </span>
                      <span className="inline-flex items-center rounded-md border border-[#E5E1D9] bg-[#F8F7F4] px-2 py-0.5 text-[10px] text-[#3E423D]">
                        <ChannelIcon size={11} className="mr-1 text-[#777A73]" />
                        {channelLabel}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-medium ${badge.className}`}>
                        {isApproved ? <Check size={10} /> : isRejected ? <X size={10} /> : <Clock3 size={10} />}
                        {badge.label}
                      </span>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[9px] font-semibold uppercase ${
                        isApproved
                          ? 'bg-[#E6F0E9] text-[#315D4A]'
                          : isRejected
                            ? 'bg-[#F9E6E3] text-[#8F3E35]'
                            : 'bg-[#FAF0DC] text-[#795A2A]'
                      }`}
                    >
                      {isApproved ? <Check size={10} /> : isRejected ? <X size={10} /> : <Clock3 size={10} />}
                      Decision: {isApproved ? 'Approved' : isRejected ? 'Rejected' : isLater ? 'Later' : 'Pending'}
                    </span>
                  </div>

                  <div className="flex min-w-0 flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <h2 className={`text-[14px] font-semibold leading-[1.35] ${isRejected ? 'text-[#666A64]' : 'text-[#1C1C1C]'}`}>
                        {item.title ?? item.action ?? 'Marketing recommendation'}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {roi !== null && (
                          <span className="rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1 text-[10px] text-[#30342F]">
                            ROI: <strong>{roi.toFixed(2)}%</strong>
                          </span>
                        )}
                        {spend !== null && (
                          <span className="rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1 text-[10px] text-[#30342F]">
                            Spend: <strong>{formatCurrency(spend)}</strong>
                          </span>
                        )}
                        {conversions !== null && (
                          <span className="rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1 text-[10px] text-[#30342F]">
                            Conversions: <strong>{conversions.toLocaleString('en-US')} units</strong>
                          </span>
                        )}
                        {targetRoi !== undefined && targetRoi !== null && (
                          <span className="rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1 text-[10px] text-[#30342F]">
                            Target Projected ROI: <strong>{targetRoi}</strong>
                          </span>
                        )}
                        {impact && !targetRoi && (
                          <span className="rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1 text-[10px] text-[#30342F]">
                            Impact: <strong>{impact}</strong>
                          </span>
                        )}
                      </div>
                      {reason && (
                        <p className="mt-1.5 text-[10px] leading-[1.45] text-[#333732]">
                          <strong>Rationale: </strong>{reason}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:justify-end">
                      <button
                        type="button"
                        onClick={() => handleStatusChange(item, 'approved', index)}
                        disabled={status !== 'pending' || loading || savingStatuses[recId]}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                          isApproved
                            ? 'border-[#173F35] bg-[#173F35] text-white'
                            : 'border-[#D8DED9] bg-white text-[#315D4A] hover:bg-[#F0F5F1]'
                        }`}
                      >
                        {isApproved && <Check size={11} />}
                        {savingStatuses[recId] ? 'Saving...' : isApproved ? 'Approved' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(item, 'rejected', index)}
                        disabled={status !== 'pending' || loading || savingStatuses[recId]}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                          isRejected
                            ? 'border-[#A94C43] bg-[#A94C43] text-white'
                            : 'border-[#DED8D5] bg-white text-[#51413E] hover:bg-[#FBF3F1]'
                        }`}
                      >
                        {isRejected && <X size={11} />}
                        {savingStatuses[recId] ? 'Saving...' : isRejected ? 'Rejected' : 'Reject'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(item, 'later', index)}
                        disabled={status !== 'pending' || loading || savingStatuses[recId]}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                          isLater
                            ? 'border-[#C9A96E] bg-[#FAF0DC] text-[#795A2A]'
                            : 'border-[#DEDCD5] bg-white text-[#4A4D47] hover:bg-[#F8F7F4]'
                        }`}
                      >
                        <Clock3 size={11} />
                        {savingStatuses[recId] ? 'Saving...' : 'Later'}
                      </button>
                    </div>
                  </div>
                  {isReviewed && <span className="sr-only">{badge.label} decision saved</span>}
                </article>
              );
            })}
          </div>
            </>
          )}
        </div>

        {strategyToolOpen && (
          <aside
            aria-label={`Market strategy and budget for ${market}`}
            className="card min-w-0 rounded-xl border border-[#E5E0D4] bg-[#FCFBF8] p-3.5 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto"
          >
            <header className="flex items-start justify-between gap-2 border-b border-[#E9E4D9] pb-3">
              <div className="flex min-w-0 items-start gap-2">
                <SlidersHorizontal size={16} className="mt-0.5 shrink-0 text-[#9A7B3F]" />
                <h2 className="text-[13px] font-semibold uppercase leading-5 tracking-wide text-[#30342F]">
                  Market Strategy &amp; Budget - {market}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close strategy tool"
                onClick={() => setStrategyToolOpen(false)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#555A54] transition-colors hover:bg-[#F0EEE8]"
              >
                <X size={15} />
              </button>
            </header>

            <section aria-labelledby="market-icp-heading" className="border-b border-[#E9E4D9] py-3">
              <div className="flex items-center gap-2">
                <Target size={15} className="text-[#9A7B3F]" />
                <h3 id="market-icp-heading" className="text-[11px] font-semibold uppercase tracking-wide text-[#4B4D45]">
                  Market ICP (Ideal Customer Profile)
                </h3>
              </div>
              {marketIcpLoading ? (
                <div role="status" className="mt-2 flex items-center gap-2 rounded-lg bg-[#F7F4EC] px-3 py-2.5 text-[10px] text-[#726342]">
                  <Sparkles size={14} className="animate-pulse" />
                  Generating the {market} customer profile…
                </div>
              ) : marketIcpError ? (
                <div role="alert" className="mt-2 rounded-lg border border-[#E8C9C5] bg-[#FFF4F2] px-3 py-2.5 text-[10px] leading-4 text-[#8F3E35]">
                  Could not load the market ICP: {marketIcpError}
                </div>
              ) : marketIcpData?.status === 'insufficient_data' ? (
                <div role="status" className="mt-2 rounded-lg border border-dashed border-[#E8DDBF] bg-[#FBF8F0] px-3 py-2.5 text-[10px] leading-4 text-[#6A5A39]">
                  {marketIcpData.message}
                </div>
              ) : marketIcpData?.status === 'generated' ? (
                <div className="mt-2 space-y-2">
                  <article className="rounded-xl border border-[#E8DDBF] bg-gradient-to-br from-[#FBF7EC] to-white p-2.5">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#EFE5CF] text-[#80683A]">
                        <UsersRound size={13} />
                      </span>
                      <h4 className="text-[9px] font-semibold uppercase tracking-wide text-[#66532E]">Who · Core Audience</h4>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-[#E3D3B0] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#554526]">
                        {coreAudience}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F4EFE4] px-2 py-1 text-[9px] text-[#6A5A39]">
                        <Gift size={11} />
                        {occasion}
                      </span>
                    </div>
                    <div className="mt-2">
                      <div className="mb-1 flex items-center gap-1 text-[8px] font-semibold uppercase tracking-wide text-[#81765F]">
                        <Heart size={11} />
                        Key Motivations
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(motivationTags.length ? motivationTags : ['Not measured']).map((tag) => (
                          <span key={tag} className="rounded-full border border-[#E5E1D9] bg-white px-2 py-0.5 text-[9px] text-[#4C5049]">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 border-t border-[#E9DFC8] pt-1.5 text-[9px] text-[#665A43]">
                      <Search size={11} className="shrink-0 text-[#887144]" />
                      <span className="font-semibold">Evidence:</span>
                      <span className="truncate">{evidence}</span>
                    </div>
                  </article>

                  <IcpDetail icon={Compass} label="Behaviour" value={behaviour} />

                  <article className="rounded-xl border border-[#E5E1D9] bg-white p-2.5">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#F1EEE7] text-[#7C6A46]">
                        <Megaphone size={13} />
                      </span>
                      <h4 className="text-[9px] font-semibold uppercase tracking-wide text-[#5D594E]">Best Channels</h4>
                    </div>
                    <div className="space-y-1">
                      {channelLines.map(({ channel, metric }) => (
                        <div key={channel} className="flex items-center justify-between gap-2 rounded-md bg-[#FCFBF8] px-2 py-1.5 text-[9px]">
                          <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[#343832]">
                            <Check size={11} className="shrink-0 text-[#52765E]" />
                            <span className="truncate">{channel}</span>
                          </span>
                          <span className="shrink-0 rounded-full bg-[#EDF3EE] px-2 py-0.5 font-medium text-[#416A54]">{metric}</span>
                        </div>
                      ))}
                    </div>
                  </article>

                  <article className="rounded-xl border border-[#EAD5AD] bg-[#FBF7EC] p-2.5">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#F3E8D3] text-[#8A6A32]">
                        <ShieldCheck size={13} />
                      </span>
                      <h4 className="text-[9px] font-semibold uppercase tracking-wide text-[#735B31]">What Not to Do</h4>
                    </div>
                    <div className="space-y-1">
                      {luxuryGuardrails.map((action) => (
                        <div key={action} className="flex items-center gap-2 text-[9px] leading-3.5 text-[#5D533F]">
                          <TriangleAlert size={11} className="shrink-0 text-[#AE8D52]" />
                          <span>{action}</span>
                        </div>
                      ))}
                    </div>
                  </article>
                </div>
              ) : (
                <div role="status" className="mt-2 rounded-lg border border-dashed border-[#E8DDBF] bg-[#FBF8F0] px-3 py-2.5 text-[10px] text-[#6A5A39]">
                  No ICP profile is loaded for this market.
                </div>
              )}
            </section>

            <section aria-labelledby="budget-simulator-heading" className="pt-3">
              <div className="flex items-center gap-2">
                <Calculator size={15} className="text-[#9A7B3F]" />
                <h3 id="budget-simulator-heading" className="text-[11px] font-semibold uppercase tracking-wide text-[#4B4D45]">
                  What-If Budget Simulator
                </h3>
              </div>
              <BudgetSimulator
                key={`${market}:${simulatorData?.scope ?? ''}:${simulatorData?.spend ?? ''}:${simulatorData?.revenue ?? ''}`}
                market={market}
                simulatorData={simulatorData}
              />
            </section>
          </aside>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E4DE] pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[12px] font-medium text-[#30332F] hover:bg-[#F8F7F4]"
            onClick={onBack}
          >
            <ArrowLeft size={15} />
            Back to Insights
          </button>
          <button
            type="button"
            className="rounded-lg px-2 py-2 text-[10px] text-[#666A64] underline-offset-2 hover:underline"
            onClick={onStartOver}
          >
            Start New Analysis
          </button>
        </div>
        <button
          type="button"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#123B30] px-4 text-[12px] font-medium text-white shadow-sm transition-colors hover:bg-[#1B4D3E]"
          onClick={handleSaveHistory}
        >
          {historySaved ? 'Saved to Analysis History' : 'Save to Analysis History'}
          <ArrowRight size={15} className="text-[#D5BE8A]" />
        </button>
      </footer>

      {chatOpen && (
        <section
          role="complementary"
          aria-label={`Ask AMIA about ${market} recommendations`}
          className="card fixed inset-x-3 top-16 bottom-3 z-30 flex min-w-0 flex-col overflow-hidden rounded-xl sm:inset-x-auto sm:right-6 sm:top-[100px] sm:bottom-[72px] sm:w-[392px] sm:max-w-[calc(100vw-24px)]"
        >
          <header className="border-b border-[#E9E6E0] bg-white px-3.5 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2.5">
                <Sparkles size={22} className="mt-0.5 shrink-0 text-[#B9975B]" />
                <div className="min-w-0">
                  <h2 className="text-[20px] font-medium leading-6 text-[#1C1C1C]" style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                    Ask AMIA
                  </h2>
                  <p className="mt-0.5 truncate text-[10px] text-[#666A64]">
                    Interactive Marketing Intelligence ({market} Market)
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close AMIA chat"
                onClick={() => onChatOpenChange(false)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#555A54] hover:bg-[#F5F3EF]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <span className="rounded-full border border-[#E9DFC8] bg-[#FBF7EC] px-2 py-1 text-[9px] font-medium text-[#795A2A]">
                ● Evidence Grounded
              </span>
              <span className="rounded-full border border-[#E9DFC8] bg-[#FBF7EC] px-2 py-1 text-[9px] font-medium text-[#795A2A]">
                ✧ Gemini 3.5 Flash Lite
              </span>
            </div>
          </header>

          <div
            role="log"
            aria-live="polite"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#FDFCFA] px-3.5 py-3"
          >
            {chatMessages.length === 0 && !chatLoading && (
              <p className="rounded-lg border border-dashed border-[#E5E1D9] bg-white px-3 py-3 text-[11px] leading-5 text-[#686D67]">
                Ask about these recommendations, the campaign metrics behind them, or compare channel performance.
              </p>
            )}
            {chatMessages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`max-w-[96%] rounded-lg px-3 py-2.5 text-[11px] leading-[1.55] ${
                  message.role === 'user'
                    ? 'ml-auto bg-[#F3F0E7] text-[#282B27]'
                    : message.isError
                      ? 'border border-error/20 bg-error/5 text-error'
                      : 'bg-[#EFF5F0] text-[#252925]'
                }`}
              >
                <p className="whitespace-pre-wrap">{String(message.content)}</p>
              </div>
            ))}
            {chatLoading && (
              <p role="status" className="rounded-lg bg-[#EFF5F0] px-3 py-2.5 text-[11px] text-[#686D67]">
                AMIA is thinking…
              </p>
            )}
            {chatError && !chatLoading && <p role="alert" className="text-[11px] text-error">{chatError}</p>}
          </div>

          <div className="border-t border-[#E9E6E0] bg-white px-3 py-2.5">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {[
                'Draft email campaign brief',
                'Compare Xiaohongshu vs Meta ROI',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onAskAi(prompt)}
                  disabled={chatLoading}
                  className="inline-flex items-center gap-1 rounded-full border border-[#E4E0D7] bg-white px-2 py-1 text-[9px] text-[#343832] hover:bg-[#F8F7F4] disabled:opacity-60"
                >
                  <Sparkles size={10} className="text-[#B9975B]" />
                  {prompt}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white p-1.5">
              <input
                type="text"
                value={chatInput}
                onChange={(event) => onChatInputChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    onAskAi();
                  }
                }}
                placeholder="Ask AMIA about these recommendations..."
                className="h-8 min-w-0 flex-1 border-0 bg-transparent px-1 text-[11px] text-[#30332F] outline-none focus:ring-0"
                disabled={chatLoading}
              />
              <button
                type="button"
                onClick={() => onAskAi()}
                disabled={chatLoading || !chatInput.trim()}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#4D826C] px-2.5 text-[10px] font-medium text-white hover:bg-[#3F715C] disabled:cursor-not-allowed disabled:opacity-55"
              >
                {chatLoading ? 'Thinking…' : 'Send Message'}
                <Send size={12} />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

