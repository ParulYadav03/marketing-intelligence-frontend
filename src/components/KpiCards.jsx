import { MousePointerClick, Target, TrendingUp, Wallet } from 'lucide-react';

function formatMoney(value) {
  const num = Number(value ?? 0);
  return `$${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPercentValue(value) {
  const num = Number(value ?? 0);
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
    icon: MousePointerClick,
    format: formatPercentValue,
  },
];

export default function KpiCards({ kpis }) {
  return (
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cardConfig.map((card, index) => {
        const Icon = card.icon;
        const value = kpis?.[card.key] ?? 0;

        return (
          <article
            key={card.key}
            className="card fade-in p-5 transition-transform duration-200 hover:-translate-y-0.5"
            style={{ animationDelay: `${index * 60}ms` }}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Icon size={20} />
              </div>
            </div>

            <p className="mt-5 text-[12px] font-medium uppercase tracking-[0.08em] text-muted">
              {card.label}
            </p>
            <p className="mt-2 text-[32px] font-bold leading-none tracking-tight text-text">
              {card.format(value)}
            </p>
          </article>
        );
      })}
    </section>
  );
}
