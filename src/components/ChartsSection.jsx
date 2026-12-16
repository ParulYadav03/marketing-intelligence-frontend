import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatChartDate, formatCurrency } from '../utils/formatters';

const axisTick = { fill: '#666862', fontSize: 11 };
const gridStroke = '#E8E5DD';

function formatAxisMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  if (Math.abs(amount) >= 10000) return `$${(amount / 1000).toLocaleString()}k`;
  return `$${amount.toLocaleString()}`;
}

function ChartCard({ title, legend, hasData, emptyMessage, takeaway, compact, children }) {
  return (
    <article
      className={`card fade-in flex min-w-0 flex-col rounded-xl ${
        compact ? 'min-h-[194px] p-3' : 'min-h-[400px] p-4 sm:p-5'
      }`}
    >
      <div className="mb-2 flex min-h-6 items-center justify-between gap-3">
        <h3 className="min-w-0 text-[14px] font-semibold leading-5 text-[#1C1C1C]">{title}</h3>
        {legend}
      </div>
      <div className={`w-full min-w-0 flex-1 ${compact ? 'h-[112px] min-h-[112px]' : 'h-[220px] min-h-[220px] sm:h-[240px] sm:min-h-[240px]'}`}>
        {hasData ? (
          children
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg bg-background px-5 text-center text-sm text-muted">
            {emptyMessage}
          </div>
        )}
      </div>
      <p className={`mt-2 rounded-lg bg-[#F8F7F4] text-[#333631] ${compact ? 'px-2.5 py-2 text-[10px] leading-[1.4]' : 'px-3 py-2.5 text-[11px] leading-[1.45]'}`}>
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
  channelEmptyMessage = 'No channel revenue data is available for this analysis.',
  compact = false,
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
  const trendWithValues = weeklyTrend.filter(
    (point) => Number.isFinite(point.spend) && Number.isFinite(point.revenue),
  );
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
  const legend = (
    <div className="flex shrink-0 items-center gap-3 text-[10px] text-[#5E625D]">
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
    <section className={`grid min-w-0 gap-4 ${compact ? 'xl:grid-cols-1' : 'xl:grid-cols-2'}`}>
      <ChartCard
        title="Revenue by Channel"
        hasData={channelData.some((channel) => Number.isFinite(channel.revenue))}
        emptyMessage={channelEmptyMessage}
        takeaway={channelTakeaway}
        compact={compact}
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
            <Bar dataKey="revenue" fill="#173F35" radius={[5, 5, 0, 0]} maxBarSize={56} name="Revenue">
              <LabelList
                dataKey="revenue"
                position="top"
                formatter={formatAxisMoney}
                style={{ fill: '#1C1C1C', fontSize: 10, fontWeight: 600 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Spend vs Revenue"
        legend={legend}
        hasData={trendWithValues.length > 0}
        emptyMessage="No dated spend and revenue data is available for this analysis."
        takeaway={trendTakeaway}
        compact={compact}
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
