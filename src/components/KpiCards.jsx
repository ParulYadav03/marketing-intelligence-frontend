import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

function formatMoney(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const num = Number(value);
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPercentValue(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const num = Number(value);
  return `${num.toFixed(2)}%`;
}

function formatCount(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return Number(value).toLocaleString('en-US', { maximumFractionDigits: 0 });
}

const cardConfig = [
  { key: 'totalSpend', label: 'Total Spend', format: formatMoney },
  { key: 'totalRevenue', label: 'Total Revenue', format: formatMoney },
  { key: 'roi', label: 'Overall ROI', format: formatPercentValue },
  {
    key: 'conversions',
    comparisonKey: 'ctr',
    label: 'Conversions / CTR',
    format: (_, kpis) =>
      `${formatCount(kpis?.conversions)} / ${formatPercentValue(kpis?.ctr)} CTR`,
  },
];

export default function KpiCards({ kpis, comparisons = {} }) {
  return (
    <section aria-label="Campaign performance metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cardConfig.map((card, index) => {
        const value = kpis?.[card.key] ?? null;
        const comparison = comparisons[card.comparisonKey ?? card.key];
        const ChangeIcon = comparison < 0 ? ArrowDownRight : ArrowUpRight;

        return (
          <article
            key={card.key}
            className="card fade-in flex min-h-[66px] min-w-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5"
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className="min-w-0">
              <p className="truncate text-[10px] font-medium uppercase tracking-[0.06em] text-[#555650]">{card.label}</p>
              <p className="mt-0.5 truncate text-[17px] font-semibold leading-5 tracking-[-0.02em] text-[#1C1C1C]">
                {card.format(value, kpis)}
              </p>
            </div>
            {Number.isFinite(comparison) && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#EDF5F0] px-1.5 py-1 text-[9px] font-medium leading-none text-[#315D4A]">
                <ChangeIcon size={11} aria-hidden="true" />
                {comparison > 0 ? '+' : ''}{comparison.toFixed(1)}% vs prev
              </span>
            )}
          </article>
        );
      })}
    </section>
  );
}
