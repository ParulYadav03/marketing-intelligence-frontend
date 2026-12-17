import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  Briefcase,
  Calculator,
  Check,
  CheckCircle2,
  Compass,
  Clock3,
  CircleDollarSign,
  Download,
  Gift,
  Heart,
  Mail,
  Megaphone,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TriangleAlert,
  TrendingUp,
  UsersRound,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toCsvString } from '../utils/csvExport';
import AmiaChatPanel from './AmiaChatPanel';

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

function addNumericEvidence(value, allowedNumbers) {
  if (typeof value === 'number') {
    if (Number.isFinite(value)) allowedNumbers.add(String(value));
    return;
  }
  if (typeof value === 'string') {
    const matches = value.match(/[-+]?\d[\d,]*(?:\.\d+)?%?/g) || [];
    matches.forEach((match) => {
      const number = Number(match.replace(/[,%]/g, ''));
      if (Number.isFinite(number)) allowedNumbers.add(String(number));
    });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => addNumericEvidence(item, allowedNumbers));
    return;
  }
  if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => addNumericEvidence(item, allowedNumbers));
  }
}

function hasUngroundedNumbers(value, evidence) {
  const allowedNumbers = new Set();
  addNumericEvidence(evidence, allowedNumbers);
  const normalizedValue = String(value).replace(/([+-])\$/g, '$1').replace(/\$/g, '');
  const matches = normalizedValue.match(/[-+]?\d[\d,]*(?:\.\d+)?%?/g) || [];
  return matches.some((match) => {
    const number = Number(match.replace(/[,%]/g, ''));
    return !Number.isFinite(number) || !allowedNumbers.has(String(number));
  });
}

function safeRecommendationText(value, evidence) {
  if (typeof value !== 'string' || /\b(?:NaN|Infinity|undefined)\b/i.test(value)) return '';
  return hasUngroundedNumbers(value, evidence) ? '' : value;
}

function getGroundedNumbers(kpis, channelData, campaignData) {
  const allowedNumbers = new Set();
  addNumericEvidence([kpis, channelData, campaignData], allowedNumbers);
  [...channelData, ...campaignData].forEach((item) => {
    const spend = getNumericValue(item.spend);
    const revenue = getNumericValue(item.revenue);
    if (spend !== null && spend > 0 && revenue !== null) {
      allowedNumbers.add(String(((revenue - spend) / spend) * 100));
      allowedNumbers.add(String(revenue - spend));
    }
  });
  return allowedNumbers;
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
  const hasData = currentSpend !== null && currentSpend >= 0 && currentRevenue !== null && currentRevenue >= 0;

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
  const currentRoi = currentSpend > 0
    ? getNumericValue(simulatorData?.roi) ?? ((currentRevenue - currentSpend) / currentSpend) * 100
    : 0;
  const projectedRoi = projectedSpend > 0
    ? ((projectedRevenue - projectedSpend) / projectedSpend) * 100
    : 0;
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
  hasFilteredDuplicates = false,
  channelData = [],
  campaignData = [],
  market = '',
  marketIcpData = null,
  marketIcpLoading = false,
  marketIcpError = '',
  onRetryMarketIcp = () => {},
  simulatorData = null,
  kpis = {},
  historySaved: historySavedProp = false,
  title,
  loading = false,
  canApplyAll = true,
  error = '',
  recommendationError = '',
  onRetryRecommendations = () => {},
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
  chatAskError = null,
  onChatInputChange = () => {},
  onAskAi = () => {},
  onRetryAsk = () => {},
}) {
  const [activeFilter, setActiveFilter] = useState('All');
  const [exportError, setExportError] = useState('');
  const [statusSaveError, setStatusSaveError] = useState('');
  const [savingStatuses, setSavingStatuses] = useState({});
  const [approvingAll, setApprovingAll] = useState(false);
  const [historySaved, setHistorySaved] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const [historySaveError, setHistorySaveError] = useState('');
  const decisionSaveInFlightRef = useRef(new Set());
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
    if (!recId || loading || decisionSaveInFlightRef.current.has(recId)) return;
    const current = normalizeStatus(statuses[recId]);
    if (current === status) return;
    decisionSaveInFlightRef.current.add(recId);
    setSavingStatuses((previous) => ({ ...previous, [recId]: status }));
    setStatusSaveError('');
    try {
      await onStatusChange(recId, status, rec);
      setExportError('');
    } catch (saveError) {
      console.error('Recommendation status save failed:', saveError);
      setStatusSaveError(saveError.message || 'Could not save recommendation decision.');
    } finally {
      decisionSaveInFlightRef.current.delete(recId);
      setSavingStatuses((previous) => {
        const next = { ...previous };
        delete next[recId];
        return next;
      });
    }
  };

  const handleApproveAll = async () => {
    if (loading || !canApplyAll || approvingAll || Object.keys(savingStatuses).length) return;
    const pending = recommendations
      .map((recommendation, index) => ({ recommendation, index }))
      .filter(({ recommendation, index }) => (
        normalizeStatus(statuses[getRecommendationId(recommendation, index)]) === 'pending'
      ));
    if (!pending.length) return;
    setApprovingAll(true);
    try {
      await Promise.all(pending.map(({ recommendation, index }) =>
        handleStatusChange(recommendation, 'approved', index),
      ));
    } finally {
      setApprovingAll(false);
    }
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
        const revenue = getNumericValue(kpis?.revenue, kpis?.totalRevenue);
        const spend = getNumericValue(kpis?.spend, kpis?.totalSpend);
        const roi = getNumericValue(kpis?.roi);
        const conversions = getNumericValue(kpis?.conversions);
        const ctr = getNumericValue(kpis?.ctr);
        const cpa = getNumericValue(kpis?.cpa, kpis?.costPerConversion);
        return {
          Market: csvSafe(market || ''),
          'KPI Revenue': csvSafe(revenue ?? ''),
          'KPI Spend': csvSafe(spend ?? ''),
          'KPI ROI': csvSafe(roi ?? ''),
          'KPI Conversions': csvSafe(conversions ?? ''),
          'KPI CTR': csvSafe(ctr ?? ''),
          'KPI CPA': csvSafe(cpa ?? ''),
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
    if (historySavedProp || historySaved || savingHistory) return;
    setSavingHistory(true);
    setHistorySaveError('');
    Promise.resolve()
      .then(() => onSaveHistory?.())
      .then(() => setHistorySaved(true))
      .catch((saveError) => {
        console.error('Analysis history save failed:', saveError);
        setHistorySaveError(saveError.message || 'Could not save this analysis to history.');
      })
      .finally(() => setSavingHistory(false));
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
  const groundedNumbers = getGroundedNumbers(kpis, channelData, campaignData);
  const evidenceForText = [kpis, channelData, campaignData, ...Array.from(groundedNumbers, Number)];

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

      {recommendationError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-error/20 bg-error/5 px-4 py-2.5 text-sm text-error">
          <span>{recommendationError}</span>
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={onRetryRecommendations}
          >
            Retry Generation
          </button>
        </div>
      )}

      {(statusError || statusSaveError || historySaveError) && (
        <div role="alert" className="rounded-lg border border-error/20 bg-error/5 px-4 py-2.5 text-sm text-error">
          {statusSaveError || statusError || historySaveError}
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
            className="card flex flex-nowrap items-center justify-between gap-2 overflow-x-auto rounded-2xl border border-[#E6E4DF] bg-white px-4 py-3 shadow-[0_2px_8px_rgba(28,36,32,0.06)]"
          >
            <div aria-label="Filter recommendations by status" className="flex shrink-0 items-center rounded-xl bg-[#F3F2EF] p-1">
              {statusFilters.map((filter) => {
                const isActive = activeFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveFilter(filter)}
                    className={`shrink-0 rounded-lg px-3 py-2 text-[12px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#17201C] text-white shadow-sm'
                        : 'text-[#62645F] hover:bg-white/70'
                    }`}
                  >
                    {filter} ({getFilterCount(filter)})
                  </button>
                );
              })}
            </div>
            <span className="sr-only">Decision Summary: {recommendations.length} Total Actions</span>
            <span className="sr-only">Total: {recommendations.length}</span>
            <span className="sr-only">Approved: {statusCounts.approved}</span>
            <span className="sr-only">Rejected: {statusCounts.rejected}</span>
            <span className="sr-only">Later: {statusCounts.later}</span>
            <span className="sr-only">Pending: {statusCounts.pending}</span>
            <div className="ml-auto flex shrink-0 flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
              <button
                type="button"
                onClick={handleApproveAll}
                disabled={loading || !canApplyAll || !hasPendingRecommendations || approvingAll || Object.keys(savingStatuses).length > 0}
                className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium text-[#17382E] transition-colors hover:bg-[#F3F7F4] disabled:opacity-50"
              >
                <CheckCircle2 size={19} strokeWidth={2} />
                {approvingAll ? 'Approving...' : allRecommendationsReviewed ? 'All Reviewed' : 'Approve All'}
              </button>
              {!strategyToolOpen && (
                <>
                  <span aria-hidden="true" className="h-8 w-px shrink-0 bg-[#DEDCD6]" />
                  <button
                    type="button"
                    aria-controls="strategy-tool-panel"
                    aria-expanded={false}
                    onClick={() => setStrategyToolOpen(true)}
                    className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D7C8A6] bg-white px-3 text-[12px] font-medium text-[#30332F] shadow-[0_1px_2px_rgba(28,36,32,0.04)] transition-colors hover:bg-[#FAF8F2]"
                  >
                    <SlidersHorizontal size={14} className="text-[#9A7B3F]" />
                    Strategy Tool
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {filtered.length === 0 ? (
              recommendationError && activeFilter === 'All' ? null : (
              <div role="status" className="card rounded-xl border-dashed px-6 py-8 text-center">
                <h3 className="text-sm font-semibold text-[#252925]">
                  {activeFilter === 'All' ? 'No recommendations yet' : `No ${activeFilter.toLowerCase()} recommendations`}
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
                {activeFilter === 'All' && (
                  <button type="button" className="btn-secondary mt-3 text-xs" onClick={onRetryRecommendations}>
                    Retry Generation
                  </button>
                )}
              </div>
              )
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
              const campaignName = String(item.campaign || item.campaign_name || item.campaignName || '')
                .trim()
                .toLowerCase();
              const campaignMetrics = campaignName
                ? campaignData.find((campaign) =>
                    String(campaign.campaign || '').trim().toLowerCase() === campaignName &&
                    (!campaign.channel || campaign.channel.toLowerCase() === item.channel?.toLowerCase()),
                  )
                : null;
              const channelMetrics = campaignMetrics || channelData.find(
                (channel) => channel.channel?.toLowerCase() === item.channel?.toLowerCase(),
              );
              const spend = getNumericValue(channelMetrics?.spend);
              const revenue = getNumericValue(channelMetrics?.revenue);
              const roi = getNumericValue(channelMetrics?.roi) ??
                (spend !== null && spend > 0 && revenue !== null
                  ? ((revenue - spend) / spend) * 100
                  : null);
              const conversions = getNumericValue(channelMetrics?.conversions);
              const rawTargetRoi = item.target_projected_roi ?? item.targetProjectedRoi ?? item.projected_roi ?? item.projectedRoi;
              const targetRoiValue = getNumericValue(rawTargetRoi);
              const targetRoi = targetRoiValue !== null &&
                groundedNumbers.has(String(targetRoiValue))
                ? `${targetRoiValue}%`
                : null;
              const segment = item.audience ?? item.segment ?? item.category ?? item.audience_segment;
              const channelLabel = `${item.channel || 'Marketing'}${segment ? ` • ${segment}` : ''}`;
              const reason = safeRecommendationText(
                item.reason ?? item.why ?? item.description ?? item.rationale,
                evidenceForText,
              );
              const impact = safeRecommendationText(
                item.estimated_impact ?? item.estimatedImpact ?? item.impact,
                evidenceForText,
              );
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
                      <div data-testid="recommendation-metric-chips" className="mt-1.5 flex min-w-0 flex-nowrap gap-1.5 overflow-hidden">
                        {roi !== null && (
                          <span title={`ROI: ${roi.toFixed(2)}%`} className="min-w-0 flex-1 truncate rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1.5 text-[12px] text-[#30342F]">
                            <span className="truncate">ROI: <strong>{roi.toFixed(2)}%</strong></span>
                          </span>
                        )}
                        {spend !== null && (
                          <span title={`Spend: ${formatCurrency(spend)}`} className="min-w-0 flex-1 truncate rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1.5 text-[12px] text-[#30342F]">
                            <span className="truncate">Spend: <strong>{formatCurrency(spend)}</strong></span>
                          </span>
                        )}
                        {conversions !== null && (
                          <span title={`Conversions: ${conversions.toLocaleString('en-US')} units`} className="min-w-0 flex-1 truncate rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1.5 text-[12px] text-[#30342F]">
                            <span className="truncate">Conversions: <strong>{conversions.toLocaleString('en-US')} units</strong></span>
                          </span>
                        )}
                        {targetRoi !== undefined && targetRoi !== null && (
                          <span title={`Target Projected ROI: ${targetRoi}`} className="min-w-0 flex-1 truncate rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1.5 text-[12px] text-[#30342F]">
                            <span className="truncate">Target Projected ROI: <strong>{targetRoi}</strong></span>
                          </span>
                        )}
                        {impact && !targetRoi && (
                          <span title={`Impact: ${impact}`} className="min-w-0 flex-1 truncate rounded-md border border-[#E7E4DE] bg-[#F8F7F4] px-2 py-1.5 text-[12px] text-[#30342F]">
                            <span className="truncate">Impact: <strong>{impact}</strong></span>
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
                        disabled={isApproved || loading || savingStatuses[recId] === 'approved'}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                          isApproved
                            ? 'border-[#173F35] bg-[#173F35] text-white'
                            : 'border-[#D8DED9] bg-white text-[#315D4A] hover:bg-[#F0F5F1]'
                        }`}
                      >
                        {isApproved && <Check size={11} />}
                        {savingStatuses[recId] === 'approved' ? 'Saving...' : isApproved ? 'Approved' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(item, 'rejected', index)}
                        disabled={isRejected || loading || savingStatuses[recId] === 'rejected'}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                          isRejected
                            ? 'border-[#A94C43] bg-[#A94C43] text-white'
                            : 'border-[#DED8D5] bg-white text-[#51413E] hover:bg-[#FBF3F1]'
                        }`}
                      >
                        {isRejected && <X size={11} />}
                        {savingStatuses[recId] === 'rejected' ? 'Saving...' : isRejected ? 'Rejected' : 'Reject'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(item, 'later', index)}
                        disabled={isLater || loading || savingStatuses[recId] === 'later'}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                          isLater
                            ? 'border-[#C9A96E] bg-[#FAF0DC] text-[#795A2A]'
                            : 'border-[#DEDCD5] bg-white text-[#4A4D47] hover:bg-[#F8F7F4]'
                        }`}
                      >
                        <Clock3 size={11} />
                        {savingStatuses[recId] === 'later' ? 'Saving...' : 'Later'}
                      </button>
                    </div>
                  </div>
                  {isReviewed && <span className="sr-only">{badge.label} decision saved</span>}
                </article>
              );
            })}
          </div>
          {hasFilteredDuplicates && recommendations.length === 1 && activeFilter === 'All' && (
            <p role="status" className="card rounded-lg border-dashed px-3 py-2 text-[11px] text-[#686D67]">
              No more distinct recommendations are available for this analysis.
            </p>
          )}
            </>
          )}
        </div>

        {strategyToolOpen && (
          <aside
            id="strategy-tool-panel"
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
              {marketIcpLoading && marketIcpData ? (
                <div role="status" className="mt-2 text-[10px] text-[#726342]">
                  Refreshing the {market} customer profile…
                </div>
              ) : null}
              {marketIcpError ? (
                <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#E8C9C5] bg-[#FFF4F2] px-3 py-2.5 text-[10px] leading-4 text-[#8F3E35]">
                  <span>Could not load the market ICP: {marketIcpError}</span>
                  <button
                    type="button"
                    onClick={onRetryMarketIcp}
                    disabled={marketIcpLoading}
                    className="shrink-0 rounded-md border border-[#D9A49E] px-2 py-1 font-semibold hover:bg-white disabled:opacity-60"
                  >
                    Retry ICP
                  </button>
                </div>
              ) : null}
              {marketIcpLoading && !marketIcpData ? (
                <div role="status" className="mt-2 flex items-center gap-2 rounded-lg bg-[#F7F4EC] px-3 py-2.5 text-[10px] text-[#726342]">
                  <Sparkles size={14} className="animate-pulse" />
                  Generating the {market} customer profile…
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
                      {luxuryGuardrails.map((action, index) => (
                        <div key={`${index}-${action}`} className="flex items-center gap-2 text-[9px] leading-3.5 text-[#5D533F]">
                          <TriangleAlert size={11} className="shrink-0 text-[#AE8D52]" />
                          <span>{action}</span>
                        </div>
                      ))}
                    </div>
                  </article>
                </div>
              ) : !marketIcpLoading && !marketIcpError ? (
                <div role="status" className="mt-2 rounded-lg border border-dashed border-[#E8DDBF] bg-[#FBF8F0] px-3 py-2.5 text-[10px] text-[#6A5A39]">
                  No ICP profile is loaded for this market.
                </div>
              ) : null}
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
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#123B30] px-4 text-[12px] font-medium text-white shadow-sm transition-colors hover:bg-[#1B4D3E] disabled:cursor-not-allowed disabled:opacity-60"
          onClick={handleSaveHistory}
          disabled={historySavedProp || historySaved || savingHistory || loading}
        >
          {savingHistory ? 'Saving...' : historySavedProp || historySaved ? 'Saved to Analysis History' : 'Save to Analysis History'}
          {savingHistory
            ? <Sparkles size={15} className="animate-spin text-[#D5BE8A]" />
            : <ArrowRight size={15} className="text-[#D5BE8A]" />}
        </button>
      </footer>

      {chatOpen && (
        <AmiaChatPanel
          market={market}
          chatMessages={chatMessages}
          chatInput={chatInput}
          chatLoading={chatLoading}
          chatError={chatError}
          chatAskError={chatAskError}
          onChatInputChange={onChatInputChange}
          onAskAi={onAskAi}
          onRetryAsk={onRetryAsk}
          onClose={() => onChatOpenChange(false)}
        />
      )}
    </div>
  );
}

