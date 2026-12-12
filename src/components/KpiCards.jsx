import {
  ArrowDownRight,
  ArrowUpRight,
  MousePointerClick,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatCurrency, formatNumber } from '../utils/formatters';

const cardConfig = [
  {
    key: 'totalSpend',
    label: 'Total Spend',
    icon: Wallet,
    format: (value) => formatCurrency(value, 'USD'),
    change: '+8% vs last week',
    trend: 'up',
    tone: 'neutral',
  },
  {
    key: 'totalRevenue',
    label: 'Total Revenue',
    icon: TrendingUp,
    format: (value) => formatCurrency(value, 'USD'),
    change: '+12% vs last week',
    trend: 'up',
    tone: 'positive',
  },
  {
    key: 'roi',
    label: 'ROI',
    icon: Target,
    format: (value) => `${formatNumber(value)}%`,
    change: '+5% vs last week',
    trend: 'up',
    tone: 'positive',
  },
  {
    key: 'avgCtr',
    label: 'Avg CTR',
    icon: MousePointerClick,
    format: (value) => `${value}%`,
    change: '-0.4% vs last week',
    trend: 'down',
    tone: 'negative',
  },
];

export default function KpiCards({ kpis }) {
  return (
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cardConfig.map((card, index) => {
        const Icon = card.icon;
        const TrendIcon = card.trend === 'up' ? ArrowUpRight : ArrowDownRight;
        const value = kpis?.[card.key];
        const trendColor = card.tone === 'negative' ? 'text-error' : 'text-success';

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
            <p className={`mt-3 inline-flex items-center gap-1.5 text-sm font-medium ${trendColor}`}>
              <TrendIcon size={16} />
              <span>{card.change}</span>
            </p>
          </article>
        );
      })}
    </section>
  );
}
