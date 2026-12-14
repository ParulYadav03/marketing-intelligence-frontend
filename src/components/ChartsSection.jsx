import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatChartDate, formatCurrency } from '../utils/formatters';

const axisTick = { fill: '#6B7280', fontSize: 12 };
const gridStroke = '#E8E5DD';

function formatAxisMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  if (Math.abs(amount) >= 10000) return `$${(amount / 1000).toLocaleString()}k`;
  return `$${amount.toLocaleString()}`;
}

function ChartCard({ title, subtitle, legend, hasData, emptyMessage, takeaway, children }) {
  return (
    <article className="card fade-in min-w-0 p-4 sm:p-5 xl:p-6">
      <div className="mb-4 flex min-h-10 items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-5 text-text">{title}</h3>
          <p className="mt-1 text-xs leading-4 text-muted">{subtitle}</p>
        </div>
        {legend}
      </div>
      <div className="h-[230px] w-full min-w-0 sm:h-[250px] xl:h-[274px]">
        {hasData ? (
          children
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg bg-background px-5 text-center text-sm text-muted">
            {emptyMessage}
          </div>
        )}
      </div>
      <p className="mt-4 rounded-xl bg-background px-4 py-3 text-sm leading-6 text-muted sm:px-5 sm:py-4 sm:text-base">
        <span className="font-semibold text-text">Simple takeaway: </span>
        {takeaway}
      </p>
    </article>
  );
}

function formatChannelNames(channels) {
  if (channels.length < 2) return channels[0] ?? '';
  if (channels.length === 2) return `${channels[0]} and ${channels[1]}`;
  return `${channels.slice(0, -1).join(', ')}, and ${channels[channels.length - 1]}`;
}

export default function ChartsSection({
  channelData,
  weeklyTrend,
  bestChannel,
  channelEmptyMessage = 'No channel revenue data is available for this analysis.',
}) {
  const channelsWithRevenue = channelData.filter((channel) => Number.isFinite(channel.revenue));
  const highestRevenue = Math.max(...channelsWithRevenue.map((channel) => channel.revenue));
  const lowestRevenue = Math.min(...channelsWithRevenue.map((channel) => channel.revenue));
  const highestChannels = channelsWithRevenue
    .filter((channel) => channel.revenue === highestRevenue)
    .map((channel) => channel.channel);
  const lowestChannels = channelsWithRevenue
    .filter((channel) => channel.revenue === lowestRevenue)
    .map((channel) => channel.channel);
  const channelTakeaway =
    channelsWithRevenue.length === 0
      ? 'There is not enough channel revenue data to compare channels.'
      : channelsWithRevenue.length === 1
        ? `${channelsWithRevenue[0].channel} recorded ${formatCurrency(highestRevenue)} in revenue; no other channel data is available for comparison.`
        : highestRevenue === lowestRevenue
          ? `Revenue was tied at ${formatCurrency(highestRevenue)} across all ${channelsWithRevenue.length} channels.`
          : `${formatChannelNames(highestChannels)} ${
              highestChannels.length > 1 ? 'tied for the highest' : 'had the highest'
            } revenue (${formatCurrency(highestRevenue)}); ${formatChannelNames(lowestChannels)} ${
              lowestChannels.length > 1 ? 'tied for the lowest' : 'had the lowest'
            } (${formatCurrency(lowestRevenue)}).`;
  const revenueLeader =
    bestChannel ??
    [...channelsWithRevenue]
      .sort((a, b) => b.revenue - a.revenue)[0]?.channel;
  const trendWithValues = weeklyTrend.filter(
    (point) => Number.isFinite(point.spend) && Number.isFinite(point.revenue),
  );
  const revenueAboveSpend = trendWithValues.filter((point) => point.revenue > point.spend).length;
  const totalSpend = trendWithValues.reduce((total, point) => total + point.spend, 0);
  const totalRevenue = trendWithValues.reduce((total, point) => total + point.revenue, 0);
  const revenueAfterSpend = totalRevenue - totalSpend;
  const trendTakeaway =
    trendWithValues.length === 0
      ? 'There is not enough dated spend and revenue data to compare these metrics.'
      : revenueAfterSpend > 0
        ? `Revenue exceeded spend by ${formatCurrency(revenueAfterSpend)} across ${trendWithValues.length} recorded days with both metrics.`
        : revenueAfterSpend < 0
          ? `Spend exceeded revenue by ${formatCurrency(Math.abs(revenueAfterSpend))} across ${trendWithValues.length} recorded days with both metrics.`
          : `Revenue matched spend across ${trendWithValues.length} recorded days with both metrics.`;
  const trendSubtitle =
    trendWithValues.length === 0
      ? 'No dated spend and revenue data is available.'
      : revenueAboveSpend === trendWithValues.length
        ? `Revenue exceeded spend on all ${trendWithValues.length} recorded days.`
        : `Revenue exceeded spend on ${revenueAboveSpend} of ${trendWithValues.length} recorded days.`;

  const legend = (
    <div className="flex shrink-0 items-center gap-3 pt-1 text-[11px] text-muted">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-primary" />
        Revenue
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-accent" />
        Spend
      </span>
    </div>
  );

  return (
    <section className="grid min-w-0 gap-4 xl:grid-cols-2 xl:gap-5">
      <ChartCard
        title="Revenue by Channel"
        subtitle={
          revenueLeader
            ? `What this means: ${revenueLeader} is driving the highest revenue.`
            : channelEmptyMessage
        }
        hasData={channelData.some((channel) => Number.isFinite(channel.revenue))}
        emptyMessage={channelEmptyMessage}
        takeaway={channelTakeaway}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={channelData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={gridStroke} strokeDasharray="4 4" vertical={false} />
            <XAxis dataKey="channel" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatAxisMoney}
              width={56}
            />
            <Tooltip
              cursor={{ fill: '#F7F6F2' }}
              formatter={(value) => formatCurrency(value)}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E8E5DD',
                boxShadow: '0 8px 20px rgba(28,36,32,0.06)',
              }}
            />
            <Bar dataKey="revenue" fill="#173F35" radius={[8, 8, 0, 0]} maxBarSize={56} name="Revenue" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Spend vs Revenue"
        subtitle={`What this means: ${trendSubtitle}`}
        legend={legend}
        hasData={trendWithValues.length > 0}
        emptyMessage="No dated spend and revenue data is available for this analysis."
        takeaway={trendTakeaway}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={weeklyTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={gridStroke} strokeDasharray="4 4" vertical={false} />
            <XAxis
              dataKey="date"
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatChartDate}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatAxisMoney}
              width={56}
            />
            <Tooltip
              labelFormatter={formatChartDate}
              formatter={(value, name) => [formatCurrency(value), name]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E8E5DD',
                boxShadow: '0 8px 20px rgba(28,36,32,0.06)',
              }}
            />
            <Line
              type="monotone"
              dataKey="spend"
              stroke="#C2A878"
              strokeWidth={3}
              dot={{ r: 3, fill: '#C2A878' }}
              activeDot={{ r: 5 }}
              name="Spend"
            />
            <Line
              type="monotone"
              dataKey="revenue"
              stroke="#173F35"
              strokeWidth={3}
              dot={{ r: 3, fill: '#173F35' }}
              activeDot={{ r: 5 }}
              name="Revenue"
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>
    </section>
  );
}
