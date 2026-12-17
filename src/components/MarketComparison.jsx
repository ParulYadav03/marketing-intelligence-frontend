import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Download,
  Plus,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MarketFlag } from './Sidebar';
import AmiaChatPanel from './AmiaChatPanel';
import { toCsvString } from '../utils/csvExport';

const STANDARD_MARKETS = ['China', 'United States', 'United Kingdom (London)', 'Chile'];
const MARKET_LABELS = {
  China: 'China',
  'United States': 'US',
  'United Kingdom (London)': 'UK',
  Chile: 'Chile',
};

function isNumber(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

function formatCurrency(value, compact = false) {
  if (!isNumber(value)) return 'N/A';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 2,
  }).format(Number(value));
}

function formatPercent(value) {
  return isNumber(value) ? `${Number(value).toFixed(1)}%` : 'N/A';
}

function formatCount(value) {
  return isNumber(value) ? Number(value).toLocaleString('en-US') : 'N/A';
}

function getRoiDeviation(entry) {
  const points = (entry?.normalized?.weeklyTrend || [])
    .map(({ spend, revenue }) => (
      isNumber(spend) && Number(spend) > 0 && isNumber(revenue)
        ? ((Number(revenue) - Number(spend)) / Number(spend)) * 100
        : null
    ))
    .filter((value) => value !== null);
  if (points.length < 2) return null;
  const mean = points.reduce((sum, value) => sum + value, 0) / points.length;
  return Math.sqrt(points.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / points.length);
}

function findBest(entries, selector, direction = 'max') {
  const valid = entries
    .map((entry) => ({ entry, value: selector(entry) }))
    .filter(({ value }) => isNumber(value));
  if (!valid.length) return null;
  return valid.reduce((best, current) => (
    direction === 'min'
      ? current.value < best.value ? current : best
      : current.value > best.value ? current : best
  )).entry;
}

function entryLabel(entry) {
  const file = entry.fileName || 'Uploaded data';
  const date = entry.createdAt ? new Date(entry.createdAt) : null;
  const dateLabel = date && !Number.isNaN(date.getTime())
    ? ` · ${date.toLocaleDateString('en-US')}`
    : '';
  return `${file}${dateLabel}`;
}

export default function MarketComparison({
  analyses = [],
  initialAnalyses = null,
  onReopenAnalysis = () => {},
  onAnalyzeMarket = () => {},
  onBack = () => {},
  backLabel = 'Back to Recommendations',
  onHistory = () => {},
  onAskAmia = () => {},
  chatOpen = false,
  chatMarket = '',
  chatMessages = [],
  chatInput = '',
  chatLoading = false,
  chatError = '',
  onChatOpenChange = () => {},
  onChatInputChange = () => {},
  onAskAi = () => {},
}) {
  const [selectedMarkets, setSelectedMarkets] = useState(STANDARD_MARKETS);
  const [selectedAnalysisIds, setSelectedAnalysisIds] = useState({});
  const [pinnedAnalyses] = useState(
    () => Array.isArray(initialAnalyses) && initialAnalyses.length >= 2 ? initialAnalyses : null,
  );
  const [customMarketsOpen, setCustomMarketsOpen] = useState(false);
  const [exportError, setExportError] = useState('');
  const isPinnedComparison = Boolean(pinnedAnalyses);

  const analysisGroups = useMemo(() => {
    const groups = new Map();
    [...analyses]
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
      .forEach((entry) => {
        const market = String(entry.market || 'Unknown');
        if (!groups.has(market)) groups.set(market, []);
        groups.get(market).push(entry);
      });
    return groups;
  }, [analyses]);

  const customMarkets = [...analysisGroups.keys()].filter(
    (market) => !STANDARD_MARKETS.includes(market) && market !== 'Unknown',
  );
  const activeMarkets = isPinnedComparison
    ? pinnedAnalyses.map((entry) => entry.market || entry.analysis?.market || 'Unknown')
    : selectedMarkets;
  const selectedEntries = isPinnedComparison
    ? pinnedAnalyses
    : activeMarkets.map((market) => {
        const group = analysisGroups.get(market) || [];
        const selectedId = selectedAnalysisIds[market];
        return group.find((entry) => String(entry.id) === selectedId) || group[0] || null;
      });
  const comparedEntries = selectedEntries.filter(Boolean);
  const hasAtLeastTwoAnalyses = comparedEntries.length >= 2;
  const highestRoiEntry = hasAtLeastTwoAnalyses
    ? findBest(comparedEntries, (entry) => entry.normalized?.kpis?.roi)
    : null;
  const highestRevenueEntry = hasAtLeastTwoAnalyses
    ? findBest(comparedEntries, (entry) => entry.normalized?.kpis?.totalRevenue)
    : null;
  const lowestRoiEntry = hasAtLeastTwoAnalyses
    ? findBest(comparedEntries, (entry) => entry.normalized?.kpis?.roi, 'min')
    : null;
  const stableEntries = comparedEntries
    .map((entry) => ({ entry, deviation: getRoiDeviation(entry) }))
    .filter(({ deviation }) => deviation !== null);
  const mostStableEntry = stableEntries.length >= 2
    ? stableEntries.reduce((best, current) => current.deviation < best.deviation ? current : best).entry
    : null;

  const toggleMarket = (market) => {
    setSelectedMarkets((current) => {
      if (current.includes(market)) {
        return current.length <= 2 ? current : current.filter((value) => value !== market);
      }
      if (current.length >= 4) return current;
      return [...current, market];
    });
  };

  const addCustomMarket = (market) => {
    setSelectedMarkets((current) => {
      if (current.includes(market) || current.length >= 4) return current;
      return [...current, market];
    });
    setCustomMarketsOpen(false);
  };

  const getSelectedEntry = (market, index) => {
    if (isPinnedComparison) return selectedEntries[index] || null;
    const group = analysisGroups.get(market) || [];
    const selectedId = selectedAnalysisIds[market];
    return group.find((entry) => String(entry.id) === selectedId) || group[0] || null;
  };
  const getMarketDisplayName = (market, index) => {
    const label = market;
    if (!isPinnedComparison) return label;
    const earlierInMarket = activeMarkets
      .slice(0, index)
      .filter((selectedMarket) => selectedMarket === market).length;
    const totalInMarket = activeMarkets.filter((selectedMarket) => selectedMarket === market).length;
    return totalInMarket > 1 ? `${label} (${earlierInMarket + 1})` : label;
  };
  const getColumnLabel = (market, entry, index) => {
    if (!isPinnedComparison) {
      return `${market}${entry ? ` (${entry.fileName || 'Uploaded data'})` : ''}`;
    }
    return `${getMarketDisplayName(market, index)}${entry ? ` (${entryLabel(entry)})` : ''}`;
  };

  const handleExport = () => {
    setExportError('');
    if (!comparedEntries.length) {
      setExportError('There are no saved analyses in this comparison to export.');
      return;
    }

    try {
      const headers = [
        'Metric',
        ...activeMarkets.map((market, index) => getColumnLabel(
          market,
          getSelectedEntry(market, index),
          index,
        )),
      ];
      const metricRows = [
        ['Total Spend', (entry) => entry?.normalized?.kpis?.totalSpend],
        ['Total Revenue', (entry) => entry?.normalized?.kpis?.totalRevenue],
        ['Overall ROI', (entry) => entry?.normalized?.kpis?.roi],
        ['Total Conversions', (entry) => entry?.normalized?.kpis?.conversions],
        ['Top Performing Channel', (entry) => entry?.normalized?.bestChannel],
      ];
      const rows = metricRows.map(([label, getter]) => ({
        Metric: label,
        ...activeMarkets.reduce((result, market, index) => {
          const entry = selectedEntries[index];
          const value = getter(entry);
          result[headers[index + 1]] = entry ? (value ?? 'N/A') : 'No Analysis Yet';
          return result;
        }, {}),
      }));

      const blob = new Blob([toCsvString(rows, headers)], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Maison-Allelique-Market-Comparison.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Market comparison export failed:', error);
      setExportError('Comparison export failed, try again.');
    }
  };

  const chartData = activeMarkets.map((market, index) => {
    const entry = selectedEntries[index];
    return {
      market: isPinnedComparison
        ? getMarketDisplayName(market, index)
        : MARKET_LABELS[market] || market,
      revenue: entry?.normalized?.kpis?.totalRevenue ?? null,
      spend: entry?.normalized?.kpis?.totalSpend ?? null,
    };
  });

  const matrixRows = [
    { label: 'Total Spend', key: 'totalSpend', getter: (entry) => entry?.normalized?.kpis?.totalSpend, direction: 'min', format: formatCurrency },
    { label: 'Total Revenue', key: 'totalRevenue', getter: (entry) => entry?.normalized?.kpis?.totalRevenue, direction: 'max', format: formatCurrency },
    { label: 'Overall ROI', key: 'roi', getter: (entry) => entry?.normalized?.kpis?.roi, direction: 'max', format: formatPercent },
    { label: 'Total Conversions', key: 'conversions', getter: (entry) => entry?.normalized?.kpis?.conversions, direction: 'max', format: (value) => isNumber(value) ? `${formatCount(value)} units` : 'N/A' },
    {
      label: 'Top Performing Channel',
      key: 'channel',
      getter: (entry) => entry?.normalized?.bestChannel,
      rankValue: (entry) => entry?.normalized?.channelData?.find(
        (channel) => channel.channel === entry?.normalized?.bestChannel,
      )?.revenue,
      direction: 'max',
      format: (value) => value || 'N/A',
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 px-4 pb-24 pt-5 md:px-5" aria-label="Cross-market performance comparison">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[30px] leading-tight font-normal tracking-[-0.02em] text-[#1C1C1C]" style={{ fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
            {isPinnedComparison ? 'Analysis Comparison' : 'Market Comparison'}
          </h1>
          <p className="mt-1 text-[13px] leading-5 text-[#555650]">
            Compare saved campaign performance and evidence across Maison Allélique target markets.
          </p>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => onAskAmia(comparedEntries[0])}
            disabled={!comparedEntries.length}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[11px] font-medium text-[#3A3A3A] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-[#FAF9F6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles size={14} className="text-[#A8874D]" />
            {chatOpen ? 'Ask AMIA' : 'Ask AMIA (Chat Closed)'}
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={!comparedEntries.length}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-[#1E3A2F] px-3 text-[11px] font-semibold text-white hover:bg-[#294B3D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={14} />
            Export Comparison (CSV)
          </button>
        </div>
      </header>

      {exportError && <div role="alert" className="rounded-lg border border-[#E8C9C5] bg-[#FFF2F1] px-3 py-2 text-[11px] text-[#8F3E35]">{exportError}</div>}

      <section aria-label="Market comparison filters" className="rounded-xl border border-[#E8E5DF] bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(28,36,32,0.03)]">
        {isPinnedComparison ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold text-[#30342F]">
              Comparing selected sessions ({pinnedAnalyses.length}):
            </span>
            {pinnedAnalyses.map((entry, index) => (
              <span
                key={`${entry.id}-${index}`}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#DAD7D1] bg-[#FCFBF8] px-2.5 py-1.5 text-[10px] font-medium text-[#454A44]"
                title={`${entry.market} · ${entryLabel(entry)}`}
              >
                <MarketFlag market={entry.market} className="h-3 w-[18px]" />
                <span className="max-w-[220px] truncate">
                  {getMarketDisplayName(entry.market, index)} · {entryLabel(entry)}
                </span>
              </span>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[11px] font-semibold text-[#30342F]">Select Markets to Compare (Choose 2-4):</span>
            {STANDARD_MARKETS.map((market) => {
              const active = selectedMarkets.includes(market);
              return (
                <button
                  key={market}
                  type="button"
                  aria-label={`Include ${market} in comparison`}
                  aria-pressed={active}
                  onClick={() => toggleMarket(market)}
                  disabled={active && selectedMarkets.length <= 2}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-semibold transition-colors disabled:cursor-not-allowed ${
                    active
                      ? 'border-[#1E3A2F] bg-[#1E3A2F] text-white'
                      : 'border-[#DAD7D1] bg-white text-[#454A44] hover:bg-[#F7F6F2]'
                  }`}
                >
                  {active ? <Check size={12} /> : null}
                  <MarketFlag market={market} className="h-3.5 w-5" />
                  {MARKET_LABELS[market] || market}
                </button>
              );
            })}
            <div className="relative">
              <button
                type="button"
                aria-expanded={customMarketsOpen}
                onClick={() => setCustomMarketsOpen((open) => !open)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-[#B9B5AA] bg-[#FCFBF8] px-2.5 text-[10px] font-medium text-[#555A54] hover:bg-[#F7F6F2]"
              >
                <Plus size={12} />
                Add Custom Market
                <ChevronDown size={12} />
              </button>
              {customMarketsOpen && (
                <div role="menu" className="absolute right-0 top-full z-30 mt-1 min-w-48 rounded-lg border border-[#E5E1D9] bg-white p-1.5 shadow-lg">
                  {customMarkets.length ? customMarkets.map((market) => (
                    <button
                      key={market}
                      type="button"
                      role="menuitem"
                      disabled={selectedMarkets.includes(market) || selectedMarkets.length >= 4}
                      onClick={() => addCustomMarket(market)}
                      className="block w-full rounded-md px-2.5 py-2 text-left text-[11px] text-[#343832] hover:bg-[#F5F3EC] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {market} · {analysisGroups.get(market)?.length || 0} saved
                    </button>
                  )) : (
                    <div className="px-2.5 py-2 text-[10px] text-[#777B75]">No custom-market analyses are saved yet.</div>
                  )}
                </div>
              )}
            </div>
            <span className="ml-auto text-[9px] text-[#777B75]">Comparison Mode: Side-by-Side ({selectedMarkets.length} Selected)</span>
            <button type="button" onClick={() => setSelectedMarkets(STANDARD_MARKETS)} className="text-[10px] font-medium text-[#416A54] hover:underline">
              Reset Filters
            </button>
          </div>
        )}
      </section>

      <section
        aria-label="Market performance cards"
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${isPinnedComparison ? '' : 'xl:grid-cols-4'}`}
      >
        {(isPinnedComparison
          ? selectedEntries.map((entry, index) => ({
              key: `${entry.id}-${index}`,
              market: entry.market || entry.analysis?.market || 'Unknown',
              entry,
              index,
            }))
          : STANDARD_MARKETS.map((market, index) => ({
              key: market,
              market,
              entry: getSelectedEntry(market, index),
              index,
            }))
        ).map(({ key, market, entry, index }) => {
          const roi = entry?.normalized?.kpis?.roi;
          const topRoi = Boolean(entry && highestRoiEntry && highestRoiEntry.id === entry.id);
          const selected = isPinnedComparison || selectedMarkets.includes(market);
          const displayMarket = isPinnedComparison
            ? getMarketDisplayName(market, index)
            : market === 'United Kingdom (London)' ? 'United Kingdom' : market;
          return (
            <button
              key={key}
              type="button"
              aria-label={entry
                ? `Open ${isPinnedComparison ? displayMarket : market} analysis${isPinnedComparison ? ` ${entry.fileName || 'Uploaded data'}` : ''}`
                : `No Analysis Yet - Analyze ${market}`}
              onClick={() => entry ? onReopenAnalysis(entry, '/results') : onAnalyzeMarket(market)}
              className={`min-h-[104px] rounded-xl border bg-white p-3 text-left shadow-[0_1px_2px_rgba(28,36,32,0.03)] transition hover:-translate-y-0.5 hover:shadow-md ${
                topRoi ? 'border-[#C9A96E] ring-1 ring-[#C9A96E]/30' : 'border-[#E5E1D9]'
              } ${selected ? '' : 'opacity-60'}`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-[12px] font-semibold text-[#252A25]">
                  <MarketFlag market={market} />
                  <span className="truncate">{displayMarket}</span>
                </span>
                {topRoi && <span className="shrink-0 rounded-full bg-[#F4EEE0] px-2 py-0.5 text-[8px] font-bold tracking-wide text-[#80683A]">★ TOP ROI</span>}
              </span>
              {entry ? (
                <>
                  <span className="mt-2 block text-[22px] leading-none font-semibold text-[#214536]">
                    {formatPercent(roi)} <span className="text-[13px] font-normal text-[#777B75]">ROI</span>
                  </span>
                  <span className="mt-1.5 block truncate text-[9px] text-[#686D67]">
                    Rev {formatCurrency(entry.normalized?.kpis?.totalRevenue, true)} · Spend {formatCurrency(entry.normalized?.kpis?.totalSpend, true)}
                  </span>
                </>
              ) : (
                <span className="mt-3 block text-[10px] font-medium text-[#8A8F86]">No Analysis Yet - Analyze</span>
              )}
            </button>
          );
        })}
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <section aria-labelledby="market-efficiency-heading" className="min-w-0 rounded-xl border border-[#E5E1D9] bg-white p-3.5 shadow-[0_1px_2px_rgba(28,36,32,0.03)]">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="market-efficiency-heading" className="flex items-center gap-2 text-[13px] font-semibold text-[#252A25]">
              <BarChart3 size={15} className="text-[#416A54]" />
              Revenue vs. Spend Efficiency
            </h2>
            <div className="flex items-center gap-3 text-[9px] text-[#686D67]">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#1E3A2F]" />Total Revenue</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#C9A96E]" />Total Spend</span>
            </div>
          </header>
          {comparedEntries.some((entry) => isNumber(entry.normalized?.kpis?.totalRevenue) || isNumber(entry.normalized?.kpis?.totalSpend)) ? (
            <div className="mt-2 h-[230px]" data-testid="comparison-chart">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#E8E5DF" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="market" tick={{ fontSize: 10, fill: '#686D67' }} axisLine={{ stroke: '#DAD7D1' }} tickLine={false} />
                  <YAxis tickFormatter={(value) => formatCurrency(value, true)} tick={{ fontSize: 9, fill: '#777B75' }} axisLine={false} tickLine={false} width={58} />
                  <Tooltip formatter={(value) => formatCurrency(value)} />
                  <Bar dataKey="revenue" name="Total Revenue" fill="#1E3A2F" radius={[4, 4, 0, 0]} maxBarSize={34} />
                  <Bar dataKey="spend" name="Total Spend" fill="#C9A96E" radius={[4, 4, 0, 0]} maxBarSize={34} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div role="status" className="mt-3 flex h-[210px] items-center justify-center rounded-lg border border-dashed border-[#E4E0D7] bg-[#FCFBF8] px-4 text-center text-[11px] text-[#777B75]">
              No saved market data is available for the selected comparison.
            </div>
          )}
        </section>

        <section aria-labelledby="market-synthesis-heading" className="min-w-0 rounded-xl border border-[#E5E1D9] bg-white p-3.5 shadow-[0_1px_2px_rgba(28,36,32,0.03)]">
          <header className="flex items-center justify-between gap-2">
            <h2 id="market-synthesis-heading" className="flex items-center gap-2 text-[13px] font-semibold text-[#252A25]">
              <Sparkles size={15} className="text-[#A8874D]" />
              AMIA Executive Synthesis
            </h2>
            <span className="rounded-full bg-[#F7F2E6] px-2 py-1 text-[8px] font-semibold tracking-wide text-[#80683A]">EXECUTIVE BRIEFING</span>
          </header>
          <div className="mt-3 rounded-md bg-[#FBF7EC] px-2.5 py-1.5 text-[10px] font-medium text-[#624E29]">
            Which market is performing best?
          </div>
          <ul className="mt-2 space-y-2 border-l-2 border-[#C9A96E] pl-3">
            {activeMarkets.map((market, index) => {
              const entry = getSelectedEntry(market, index);
              if (!entry) {
                return <li key={`${market}-${index}`} className="text-[10px] leading-4 text-[#777B75]"><strong>{getMarketDisplayName(market, index)}:</strong> No saved analysis yet.</li>;
              }

              const roiValues = comparedEntries.map((e) => e.normalized?.kpis?.roi).filter(isNumber);
              const revenueValues = comparedEntries.map((e) => e.normalized?.kpis?.totalRevenue).filter(isNumber);
              const roiTie = roiValues.length > 1 && roiValues.every((v) => v === roiValues[0]);
              const revenueTie = revenueValues.length > 1 && revenueValues.every((v) => v === revenueValues[0]);
              const tags = [];
              if (roiTie) { if (isNumber(entry.normalized?.kpis?.roi)) tags.push(`ROI Tie ${formatPercent(entry.normalized?.kpis?.roi)}`); }
              else if (entry === highestRoiEntry) tags.push(`Highest ROI ${formatPercent(entry.normalized?.kpis?.roi)}`);
              if (revenueTie) { if (isNumber(entry.normalized?.kpis?.totalRevenue)) tags.push(`Revenue Tie ${formatCurrency(entry.normalized?.kpis?.totalRevenue, true)}`); }
              else if (entry === highestRevenueEntry) tags.push(`Highest revenue ${formatCurrency(entry.normalized?.kpis?.totalRevenue, true)}`);
              if (entry === mostStableEntry) tags.push('Most stable dated ROI');
              if (entry === lowestRoiEntry && entry !== highestRoiEntry) tags.push('Lowest ROI among selected analyses');
              const details = tags.length
                ? tags.join(' · ')
                : hasAtLeastTwoAnalyses
                  ? `ROI ${formatPercent(entry.normalized?.kpis?.roi)} · Revenue ${formatCurrency(entry.normalized?.kpis?.totalRevenue, true)}`
                  : `ROI ${formatPercent(entry.normalized?.kpis?.roi)} · Revenue ${formatCurrency(entry.normalized?.kpis?.totalRevenue, true)} · More markets needed to rank`;
              const flag = market === 'China'
                ? '🇨🇳'
                : market === 'United States'
                  ? '🇺🇸'
                  : market === 'United Kingdom (London)'
                    ? '🇬🇧'
                    : market === 'Chile'
                      ? '🇨🇱'
                      : '🌐';
              const trendCount = entry.normalized?.weeklyTrend?.length ?? 0;
              return (
                <li key={`${entry.id}-${index}`} className="text-[10px] leading-4 text-[#343832]">
                  <span className="mr-1">{flag}</span>
                  <strong>{getMarketDisplayName(market, index)}:</strong>{' '}
                  {isPinnedComparison && <span className="text-[#686D67]">{entry.fileName || 'Uploaded data'} · </span>}
                  {details}
                  {mostStableEntry === null && (
                    <span className="ml-1 text-[#777B75]">
                      ({trendCount < 2 ? 'not enough dated data' : 'not enough markets with dated data'} to compare stability)
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section aria-labelledby="regional-matrix-heading" className="overflow-hidden rounded-xl border border-[#E5E1D9] bg-white shadow-[0_1px_2px_rgba(28,36,32,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pt-3.5">
          <h2 id="regional-matrix-heading" className="flex items-center gap-2 text-[13px] font-semibold text-[#252A25]">
            <Target size={15} className="text-[#416A54]" />
            Regional Performance Matrix
          </h2>
          <span className="text-[9px] text-[#777B75]">
            {isPinnedComparison ? 'One column per selected analysis' : 'Choose a saved dataset per market'}
          </span>
        </div>
        <div className="mt-2 overflow-x-auto px-3.5 pb-3.5">
          <table className="min-w-[760px] w-full border-collapse text-left text-[10px]">
            <thead>
              <tr className="border-b border-[#E8E5DF] bg-[#FCFBF8]">
                <th scope="col" className="w-[170px] px-2.5 py-2 font-semibold text-[#5D625B]">Metric</th>
                {activeMarkets.map((market, index) => {
                  const group = analysisGroups.get(market) || [];
                  const entry = getSelectedEntry(market, index);
                  return (
                    <th key={`${entry?.id || market}-${index}`} scope="col" className="min-w-[145px] px-2.5 py-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#252A25]">
                        <MarketFlag market={market} className="h-3 w-[18px]" />
                        <span className="truncate">{getMarketDisplayName(market, index)}</span>
                      </div>
                      {isPinnedComparison ? (
                        <p className="mt-1 max-w-full truncate text-[8px] font-normal text-[#686D67]" title={entry ? entryLabel(entry) : undefined}>
                          {entry ? entryLabel(entry) : 'Saved analysis unavailable'}
                        </p>
                      ) : (
                        <select
                          aria-label={`Select saved analysis for ${market}`}
                          value={entry?.id ?? ''}
                          disabled={!group.length}
                          onChange={(event) => setSelectedAnalysisIds((previous) => ({ ...previous, [market]: event.target.value }))}
                          className="mt-1 max-w-full rounded border border-[#E8E5DF] bg-white px-1.5 py-1 text-[8px] font-normal text-[#686D67] disabled:opacity-70"
                        >
                          {!group.length && <option value="">No saved analysis</option>}
                          {group.map((analysis) => (
                            <option key={analysis.id} value={analysis.id}>{entryLabel(analysis)}</option>
                          ))}
                        </select>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {matrixRows.map((row) => {
                const bestEntry = row.direction
                  ? findBest(comparedEntries, row.rankValue || row.getter, row.direction)
                  : null;
                return (
                  <tr key={row.key} className="border-b border-[#EFEEEA] last:border-0">
                    <th scope="row" className="px-2.5 py-2 font-medium text-[#4C514B]">{row.label}</th>
                    {activeMarkets.map((market, index) => {
                      const entry = getSelectedEntry(market, index);
                      const value = row.getter(entry);
                      const best = entry && bestEntry?.id === entry.id;
                      const showGold = best && (row.key === 'roi' || row.key === 'totalRevenue');
                      const showLowestSpend = best && row.key === 'totalSpend';
                      return (
                        <td key={`${entry?.id || market}-${index}`} className={`px-2.5 py-2 ${showGold ? 'bg-[#FBF6E8] font-semibold text-[#735B31]' : 'text-[#343832]'}`}>
                          {entry ? (
                            <div className="flex flex-col gap-0.5">
                              <span>{row.format(value)}</span>
                              {showLowestSpend && <span className="text-[9px] font-medium text-[#6B7280]">Lowest spend</span>}
                            </div>
                          ) : (
                            <button type="button" onClick={() => onAnalyzeMarket(market)} className="text-left text-[9px] font-medium text-[#416A54] hover:underline">
                              No Analysis Yet - Analyze
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              <tr className="border-t border-[#E8E5DF] bg-[#FCFBF8]">
                <th scope="row" className="px-2.5 py-2 font-medium text-[#4C514B]">Actions</th>
                {activeMarkets.map((market, index) => {
                  const entry = getSelectedEntry(market, index);
                  return (
                    <td key={`${entry?.id || market}-${index}`} className="px-2.5 py-2">
                      {entry ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => onReopenAnalysis(entry, '/recommendations')} className="inline-flex items-center gap-1 font-semibold text-[#315D4A] hover:underline">
                            View Recommendations <ArrowRight size={11} />
                          </button>
                          <button type="button" onClick={() => onReopenAnalysis(entry, '/results')} className="inline-flex items-center gap-1 rounded-full border border-[#DAD7D1] bg-white px-2 py-1 font-medium text-[#454A44] hover:bg-[#F5F3EC]">
                            Reopen
                          </button>
                        </div>
                      ) : (
                        <span className="text-[#A0A39D]">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <footer className="sticky bottom-0 z-10 -mx-4 mt-0 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E4DE] bg-[#FAF9F6]/95 px-4 py-2.5 backdrop-blur-sm md:-mx-5 md:px-5">
        <button type="button" onClick={onBack} className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[11px] font-medium text-[#3A3A3A] hover:bg-[#F8F7F4]">
          <ArrowLeft size={14} />
          {backLabel}
        </button>
        <button type="button" onClick={onHistory} className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1E3A2F] px-3 text-[11px] font-medium text-white hover:bg-[#294B3D]">
          Proceed to Analysis History
          <ArrowRight size={14} />
        </button>
      </footer>
      {chatOpen && (
        <AmiaChatPanel
          market={chatMarket}
          chatMessages={chatMessages}
          chatInput={chatInput}
          chatLoading={chatLoading}
          chatError={chatError}
          onChatInputChange={onChatInputChange}
          onAskAi={onAskAi}
          onClose={() => onChatOpenChange(false)}
        />
      )}
    </div>
  );
}
