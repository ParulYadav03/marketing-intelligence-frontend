import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  Download,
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
import { getAnalysisDatasetFingerprint } from '../utils/analysisFingerprint';
import { toCsvString } from '../utils/csvExport';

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

function getAnalysisRoi(entry) {
  const spend = entry?.normalized?.kpis?.totalSpend;
  const revenue = entry?.normalized?.kpis?.totalRevenue;
  if (!isNumber(spend) || !isNumber(revenue)) return null;
  if (Number(spend) === 0) return null;
  return ((Number(revenue) - Number(spend)) / Number(spend)) * 100;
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

function containsMarketName(answer, market) {
  const aliases = {
    'United States': ['United States', 'United States (USA)', 'USA', 'US'],
    'United Kingdom (London)': ['United Kingdom', 'United Kingdom (London)', 'UK', 'London'],
  }[market] || [market];
  return aliases.some((alias) =>
    new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`, 'i').test(answer),
  );
}

export default function MarketComparison({
  analyses = [],
  initialAnalyses = null,
  onReopenAnalysis = () => {},
  onBack = () => {},
  backLabel = 'Back to Recommendations',
  onHistory = () => {},
  onSelectionChange = () => {},
  onGenerateSynthesis,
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
  const [selectedAnalysisIds, setSelectedAnalysisIds] = useState(
    () => Array.isArray(initialAnalyses) ? initialAnalyses.map((entry) => String(entry.id)) : [],
  );
  const [exportError, setExportError] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [synthesis, setSynthesis] = useState('');
  const [synthesisError, setSynthesisError] = useState('');
  const [synthesisLoading, setSynthesisLoading] = useState(false);
  const [synthesisRetryCount, setSynthesisRetryCount] = useState(0);
  const isPinnedComparison = Array.isArray(initialAnalyses) && initialAnalyses.length > 0;

  const selectedEntries = selectedAnalysisIds
    .map((id) => analyses.find((entry) => String(entry.id) === id))
    .filter(Boolean);
  const activeMarkets = selectedEntries.map((entry) => entry.market || entry.analysis?.market || 'Unknown');
  const comparedEntries = selectedEntries;
  const hasAtLeastTwoAnalyses = comparedEntries.length >= 2;
  const identicalPair = selectedEntries.flatMap((entry, index) =>
    selectedEntries.slice(index + 1).map((otherEntry, otherOffset) => ({
      entry,
      otherEntry,
      index,
      otherIndex: index + otherOffset + 1,
    })),
  ).find(({ entry, otherEntry }) => {
    const fingerprint = getAnalysisDatasetFingerprint(entry);
    return fingerprint && fingerprint === getAnalysisDatasetFingerprint(otherEntry);
  });
  const hasIdenticalAnalyses = Boolean(identicalPair);
  const canCompare = hasAtLeastTwoAnalyses && !hasIdenticalAnalyses;
  const highestRoiEntry = canCompare
    ? findBest(comparedEntries, getAnalysisRoi)
    : null;
  const toggleAnalysis = (entry) => {
    const id = String(entry.id);
    const isSelected = selectedAnalysisIds.includes(id);
    const next = isSelected
      ? selectedAnalysisIds.filter((selectedId) => selectedId !== id)
      : null;
    if (!isSelected) {
      const fingerprint = getAnalysisDatasetFingerprint(entry);
      const duplicate = fingerprint && selectedEntries.find(
        (selectedEntry) => getAnalysisDatasetFingerprint(selectedEntry) === fingerprint,
      );
      if (duplicate) {
        const duplicateIndex = selectedEntries.findIndex(
          (selectedEntry) => String(selectedEntry.id) === String(duplicate.id),
        );
        const duplicateMarket = duplicate.market || duplicate.analysis?.market || 'Unknown';
        const candidateMarket = entry.market || entry.analysis?.market || 'Unknown';
        const sameMarketSelectedCount = activeMarkets.filter((market) => market === candidateMarket).length;
        const duplicateLabel = sameMarketSelectedCount > 0
          ? `${duplicateMarket} (${duplicateIndex + 1})`
          : getMarketDisplayName(duplicateMarket, duplicateIndex);
        const candidateOrdinal = activeMarkets.filter((market) => market === candidateMarket).length + 1;
        const candidateLabel = candidateOrdinal > 1
          ? `${candidateMarket} (${candidateOrdinal})`
          : candidateMarket;
        setSelectionError(
          `${duplicateLabel} and ${candidateLabel} are the same dataset (${entry.fileName || duplicate.fileName || 'Uploaded data'}). Please select a different market or file to compare.`,
        );
        return;
      }
    }
    const selection = isSelected
      ? next
      : selectedAnalysisIds.length < 4
        ? [...selectedAnalysisIds, id]
        : null;
    if (!selection) {
      setSelectionError('Max 4 analyses can be compared');
      return;
    }
    setSelectionError('');
    setSelectedAnalysisIds(selection);
    onSelectionChange(selection);
  };
  const getSelectedEntry = (_market, index) => selectedEntries[index] || null;
  const getMarketDisplayName = (market, index) => {
    const label = market;
    const earlierInMarket = activeMarkets
      .slice(0, index)
      .filter((selectedMarket) => selectedMarket === market).length;
    const totalInMarket = activeMarkets.filter((selectedMarket) => selectedMarket === market).length;
    return totalInMarket > 1 ? `${label} (${earlierInMarket + 1})` : label;
  };
  const getColumnLabel = (market, entry, index) => {
    return `${getMarketDisplayName(market, index)}${entry ? ` (${entryLabel(entry)})` : ''}`;
  };

  const selectionKey = selectedAnalysisIds.join('|');
  const analysisSignature = analyses.map((entry) => [
    entry.id,
    entry.contentHash || '',
    entry.market || entry.analysis?.market || '',
    entry.normalized?.kpis?.totalSpend ?? '',
    entry.normalized?.kpis?.totalRevenue ?? '',
  ].join(':')).join('|');

  useEffect(() => {
    if (!canCompare) {
      setSynthesis('');
      setSynthesisError('');
      setSynthesisLoading(false);
      return undefined;
    }

    let cancelled = false;
    setSynthesis('');
    setSynthesisError('');
    setSynthesisLoading(true);
    Promise.resolve()
      .then(() => (
        typeof onGenerateSynthesis === 'function'
          ? onGenerateSynthesis(comparedEntries)
          : comparedEntries.map((entry) => {
              const market = entry.market || entry.analysis?.market || 'Unknown';
              return `${market}: ROI ${formatPercent(getAnalysisRoi(entry))}, revenue ${formatCurrency(entry.normalized?.kpis?.totalRevenue)}.`;
            }).join(' ')
      ))
      .then((answer) => {
        if (cancelled) return;
        if (typeof answer !== 'string' || !answer.trim()) {
          throw new Error('Empty synthesis response');
        }
        const selectedMarketNames = new Set(
          comparedEntries.map((entry) => entry.market || entry.analysis?.market || 'Unknown'),
        );
        const mentionsUnselectedMarket = analyses.some((entry) => {
          const market = entry.market || entry.analysis?.market || 'Unknown';
          return !selectedMarketNames.has(market) && containsMarketName(answer, market);
        });
        if (mentionsUnselectedMarket) {
          throw new Error('Synthesis mentions a market outside the selected analyses.');
        }
        setSynthesis(answer);
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Market comparison synthesis failed:', error);
        setSynthesisError('Failed to generate synthesis.');
      })
      .finally(() => {
        if (!cancelled) setSynthesisLoading(false);
      });

    return () => { cancelled = true; };
  }, [selectionKey, analysisSignature, canCompare, onGenerateSynthesis, synthesisRetryCount]);

  const handleExport = () => {
    setExportError('');
    if (!canCompare) {
      setExportError('Select at least 2 analyses to compare before exporting.');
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
        ['Spend', (entry) => entry?.normalized?.kpis?.totalSpend],
        ['Revenue', (entry) => entry?.normalized?.kpis?.totalRevenue],
        ['ROI', getAnalysisRoi],
        ['Conversions', (entry) => entry?.normalized?.kpis?.conversions],
        ['Clicks', (entry) => entry?.normalized?.kpis?.clicks],
        ['Impressions', (entry) => entry?.normalized?.kpis?.impressions],
        ['Top ROI', (entry) => entry?.id === highestRoiEntry?.id ? 'TOP ROI' : ''],
      ];
      const rows = metricRows.map(([label, getter]) => ({
        Metric: label,
        ...activeMarkets.reduce((result, market, index) => {
          const entry = selectedEntries[index];
          const value = getter(entry);
          result[headers[index + 1]] = entry ? (value ?? 'N/A') : 'No saved analysis';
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
      market: `${getMarketDisplayName(market, index)} · ${entry.fileName || 'Uploaded data'}`,
      revenue: entry?.normalized?.kpis?.totalRevenue ?? null,
      spend: entry?.normalized?.kpis?.totalSpend ?? null,
    };
  });

  const matrixRows = [
    { label: 'Spend', key: 'totalSpend', getter: (entry) => entry?.normalized?.kpis?.totalSpend, direction: 'min', format: formatCurrency },
    { label: 'Revenue', key: 'totalRevenue', getter: (entry) => entry?.normalized?.kpis?.totalRevenue, direction: 'max', format: formatCurrency },
    { label: 'ROI', key: 'roi', getter: getAnalysisRoi, direction: 'max', format: formatPercent },
    { label: 'Conversions', key: 'conversions', getter: (entry) => entry?.normalized?.kpis?.conversions, direction: 'max', format: formatCount },
    { label: 'Clicks', key: 'clicks', getter: (entry) => entry?.normalized?.kpis?.clicks, direction: 'max', format: formatCount },
    { label: 'Impressions', key: 'impressions', getter: (entry) => entry?.normalized?.kpis?.impressions, direction: 'max', format: formatCount },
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
            disabled={!canCompare}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#DAD7D1] bg-white px-3 text-[11px] font-medium text-[#3A3A3A] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-[#FAF9F6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles size={14} className="text-[#A8874D]" />
            {chatOpen ? 'Ask AMIA' : 'Ask AMIA (Chat Closed)'}
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={!canCompare}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-[#1E3A2F] px-3 text-[11px] font-semibold text-white hover:bg-[#294B3D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={14} />
            Export Comparison (CSV)
          </button>
        </div>
      </header>

      {exportError && <div role="alert" className="rounded-lg border border-[#E8C9C5] bg-[#FFF2F1] px-3 py-2 text-[11px] text-[#8F3E35]">{exportError}</div>}

      <section aria-label="Market comparison filters" className="rounded-xl border border-[#E8E5DF] bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(28,36,32,0.03)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[11px] font-semibold text-[#30342F]">Select saved analyses (2-4):</span>
          {analyses.map((entry) => {
            const id = String(entry.id);
            const selected = selectedAnalysisIds.includes(id);
            const market = entry.market || entry.analysis?.market || 'Unknown';
            return (
              <button
                key={id}
                type="button"
                aria-label={`Select saved analysis for ${market} (${entry.fileName || 'Uploaded data'})`}
                aria-pressed={selected}
                onClick={() => toggleAnalysis(entry)}
                className={`inline-flex h-8 max-w-full items-center gap-1.5 rounded-lg border px-2.5 text-[10px] font-semibold ${
                  selected ? 'border-[#1E3A2F] bg-[#1E3A2F] text-white' : 'border-[#DAD7D1] bg-white text-[#454A44] hover:bg-[#F7F6F2]'
                }`}
                title={`${market} · ${entryLabel(entry)}`}
              >
                {selected && <Check size={12} />}
                <MarketFlag market={market} className="h-3.5 w-5" />
                <span className="max-w-[220px] truncate">{market} · {entry.fileName || 'Uploaded data'}</span>
              </button>
            );
          })}
          <span className="ml-auto text-[9px] text-[#777B75]">{selectedAnalysisIds.length} of 4 selected</span>
        </div>
        {selectionError && <p role="alert" className="mt-2 text-[11px] font-medium text-[#9F3933]">{selectionError}</p>}
      </section>

      {hasIdenticalAnalyses ? (
        <section role="status" className="rounded-xl border border-dashed border-[#D96C5C] bg-[#FFF8F7] px-5 py-10 text-center">
          <p className="text-[14px] font-semibold text-[#8F3E35]">Selected analyses are identical. Select a different analysis to compare.</p>
          <button
            type="button"
            onClick={onHistory}
            className="mt-4 rounded-lg bg-[#1E3A2F] px-3 py-2 text-[11px] font-medium text-white"
          >
            Back to History
          </button>
        </section>
      ) : !hasAtLeastTwoAnalyses && (
        <section role="status" className="rounded-xl border border-dashed border-[#DAD7D1] bg-white px-5 py-10 text-center">
          <p className="text-[14px] font-semibold text-[#343832]">Select at least 2 analyses to compare</p>
          <p className="mt-1 text-[12px] text-[#777B75]">Choose two to four saved analyses above to view their KPIs side by side.</p>
        </section>
      )}

      {canCompare && (
      <section
        aria-label="Market performance cards"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {selectedEntries.map((entry, index) => {
          const market = entry.market || entry.analysis?.market || 'Unknown';
          const roi = getAnalysisRoi(entry);
          const topRoi = Boolean(highestRoiEntry && highestRoiEntry.id === entry.id);
          const displayMarket = getMarketDisplayName(market, index);
          return (
            <button
              key={`${entry.id}-${index}`}
              type="button"
              aria-label={`Open ${displayMarket} analysis ${entry.fileName || 'Uploaded data'}`}
              onClick={() => onReopenAnalysis(entry, '/results')}
              className={`min-h-[104px] rounded-xl border bg-white p-3 text-left shadow-[0_1px_2px_rgba(28,36,32,0.03)] transition hover:-translate-y-0.5 hover:shadow-md ${
                topRoi ? 'border-[#C9A96E] ring-1 ring-[#C9A96E]/30' : 'border-[#E5E1D9]'
              }`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 text-[12px] font-semibold text-[#252A25]">
                  <MarketFlag market={market} />
                  <span className="truncate">{displayMarket}</span>
                </span>
                {topRoi && <span className="shrink-0 rounded-full bg-[#F4EEE0] px-2 py-0.5 text-[8px] font-bold tracking-wide text-[#80683A]">★ TOP ROI</span>}
              </span>
              <span className="mt-2 block text-[22px] leading-none font-semibold text-[#214536]">
                {formatPercent(roi)} <span className="text-[13px] font-normal text-[#777B75]">ROI</span>
              </span>
              <span className="mt-1.5 block truncate text-[9px] text-[#686D67]">
                Rev {formatCurrency(entry.normalized?.kpis?.totalRevenue, true)} · Spend {formatCurrency(entry.normalized?.kpis?.totalSpend, true)}
              </span>
            </button>
          );
        })}
      </section>
      )}

      {canCompare && (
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
              <p className="sr-only" data-testid="comparison-chart-data">
                {chartData.map((item) => `${item.market}: revenue ${formatCurrency(item.revenue)}, spend ${formatCurrency(item.spend)}`).join('; ')}
              </p>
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
          {synthesisLoading ? (
            <p role="status" className="mt-3 text-[11px] text-[#777B75]">AMIA is preparing the comparison synthesis...</p>
          ) : synthesisError ? (
            <div className="mt-3">
              <p role="alert" className="text-[11px] text-[#9F3933]">{synthesisError}</p>
              <button
                type="button"
                onClick={() => setSynthesisRetryCount((count) => count + 1)}
                className="mt-2 rounded-md border border-[#DAD7D1] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#315D4A]"
              >
                Retry Synthesis
              </button>
            </div>
          ) : (
            <p className="mt-3 whitespace-pre-wrap text-[11px] leading-5 text-[#343832]">{synthesis}</p>
          )}
        </section>
      </div>
      )}

      {canCompare && (
      <section aria-labelledby="regional-matrix-heading" className="overflow-hidden rounded-xl border border-[#E5E1D9] bg-white shadow-[0_1px_2px_rgba(28,36,32,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 pt-3.5">
          <h2 id="regional-matrix-heading" className="flex items-center gap-2 text-[13px] font-semibold text-[#252A25]">
            <Target size={15} className="text-[#416A54]" />
            Regional Performance Matrix
          </h2>
          <span className="text-[9px] text-[#777B75]">
            One column per selected analysis
          </span>
        </div>
        <div className="mt-2 overflow-x-auto px-3.5 pb-3.5">
          <table className="min-w-[760px] w-full border-collapse text-left text-[10px]">
            <thead>
              <tr className="border-b border-[#E8E5DF] bg-[#FCFBF8]">
                <th scope="col" className="w-[170px] px-2.5 py-2 font-semibold text-[#5D625B]">Metric</th>
                {activeMarkets.map((market, index) => {
                  const entry = getSelectedEntry(market, index);
                  return (
                    <th key={`${entry?.id || market}-${index}`} scope="col" className="min-w-[145px] px-2.5 py-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#252A25]">
                        <MarketFlag market={market} className="h-3 w-[18px]" />
                        <span className="truncate">{getMarketDisplayName(market, index)}</span>
                      </div>
                      <p className="mt-1 max-w-full truncate text-[8px] font-normal text-[#686D67]" title={entry ? entryLabel(entry) : undefined}>
                        {entry ? entryLabel(entry) : 'Saved analysis unavailable'}
                      </p>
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
                          <div className="flex flex-col gap-0.5">
                            <span>{row.format(value)}</span>
                            {showLowestSpend && <span className="text-[9px] font-medium text-[#6B7280]">Lowest spend</span>}
                          </div>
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
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={() => onReopenAnalysis(entry, '/recommendations')} className="inline-flex items-center gap-1 font-semibold text-[#315D4A] hover:underline">
                          View Recommendations <ArrowRight size={11} />
                        </button>
                        <button type="button" onClick={() => onReopenAnalysis(entry, '/results')} className="inline-flex items-center gap-1 rounded-full border border-[#DAD7D1] bg-white px-2 py-1 font-medium text-[#454A44] hover:bg-[#F5F3EC]">
                          Reopen
                        </button>
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      )}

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
