import { Sparkles, Target, TrendingUp, Wallet } from 'lucide-react';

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

const cardConfig = [
  {
    key: 'totalSpend',
    label: 'Total Spend',
    icon: Wallet,
    format: formatMoney,
  },
  {
    key: 'totalRevenue',
    label: 'Total Revenue',
    icon: TrendingUp,
    format: formatMoney,
  },
  {
    key: 'roi',
    label: 'ROI',
    icon: Target,
    format: formatPercentValue,
  },
  {
    key: 'ctr',
    label: 'Avg CTR',
    icon: Sparkles,
    format: formatPercentValue,
  },
];

export default function KpiCards({ kpis, comparisons = {} }) {
  return (
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cardConfig.map((card, index) => {
        const Icon = card.icon;
        const value = kpis?.[card.key] ?? null;
        const comparison = comparisons[card.key];

        return (
          <article
            key={card.key}
            className="card fade-in flex min-h-[158px] flex-col p-5 transition-transform duration-200 hover:-translate-y-0.5"
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium uppercase tracking-[0.06em] text-muted">{card.label}</p>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-primary/5 text-primary shadow-sm">
                <Icon size={18} />
              </div>
            </div>

            <p className="mt-3 text-[28px] font-bold leading-tight tracking-tight text-text sm:text-[30px]">
              {card.format(value)}
            </p>
            {Number.isFinite(comparison) && (
              <p className="mt-auto inline-flex w-fit rounded-full bg-success/10 px-2.5 py-1 text-[11px] font-medium text-success">
                {comparison > 0 ? '+' : ''}
                {comparison.toFixed(1)}% vs previous period
              </p>
            )}
          </article>
        );
      })}
    </section>
  );
}
