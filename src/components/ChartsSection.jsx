import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '../utils/formatters';

const axisTick = { fill: '#666862', fontSize: 11 };
const gridStroke = '#E8E5DD';

function formatAxisMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  if (Math.abs(amount) >= 10000) return `$${(amount / 1000).toLocaleString()}k`;
  return `$${amount.toLocaleString()}`;
}

function formatAxisPercent(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? `${amount.toFixed(1)}%` : '';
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
  campaignData = [],
  channelEmptyMessage = 'No channel revenue data is available for this analysis.',
  compact = false,
}) {
  const channelsWithRevenue = channelData.filter((channel) => Number.isFinite(channel.revenue));
  const highestRevenue = channelsWithRevenue.length
    ? Math.max(...channelsWithRevenue.map((channel) => channel.revenue))
    : null;
  const lowestRevenue = channelsWithRevenue.length
    ? Math.min(...channelsWithRevenue.map((channel) => channel.revenue))
    : null;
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
  const campaignsWithRoi = campaignData.filter((campaign) => Number.isFinite(campaign.roi));
  const highestCampaignRoi = campaignsWithRoi.length
    ? Math.max(...campaignsWithRoi.map((campaign) => campaign.roi))
    : null;
  const lowestCampaignRoi = campaignsWithRoi.length
    ? Math.min(...campaignsWithRoi.map((campaign) => campaign.roi))
    : null;
  const highestRoiCampaigns = campaignsWithRoi
    .filter((campaign) => campaign.roi === highestCampaignRoi)
    .map((campaign) => campaign.campaign);
  const lowestRoiCampaigns = campaignsWithRoi
    .filter((campaign) => campaign.roi === lowestCampaignRoi)
    .map((campaign) => campaign.campaign);
  const campaignTakeaway =
    campaignsWithRoi.length === 0
      ? 'There is not enough campaign spend and revenue data to calculate ROI.'
      : campaignsWithRoi.length === 1
        ? `${campaignsWithRoi[0].campaign} recorded ${formatAxisPercent(highestCampaignRoi)} ROI; no other campaign data is available for comparison.`
        : highestCampaignRoi === lowestCampaignRoi
          ? `ROI was tied at ${formatAxisPercent(highestCampaignRoi)} across all ${campaignsWithRoi.length} campaigns.`
          : `${formatChannelNames(highestRoiCampaigns)} ${
              highestRoiCampaigns.length > 1 ? 'tied for the highest' : 'had the highest'
            } ROI (${formatAxisPercent(highestCampaignRoi)}); ${formatChannelNames(lowestRoiCampaigns)} ${
              lowestRoiCampaigns.length > 1 ? 'tied for the lowest' : 'had the lowest'
            } (${formatAxisPercent(lowestCampaignRoi)}).`;

  return (
    <section className={`grid min-w-0 gap-4 ${compact ? 'xl:grid-cols-1' : 'xl:grid-cols-2'}`}>
      <ChartCard
        title="Channel Performance"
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
        title="Campaign ROI Breakdown"
        hasData={campaignsWithRoi.length > 0}
        emptyMessage="No campaign ROI data is available for this analysis."
        takeaway={campaignTakeaway}
        compact={compact}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={campaignData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={gridStroke} strokeDasharray="4 4" vertical={false} />
            <XAxis
              dataKey="campaign"
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              tickFormatter={formatAxisPercent}
              width={56}
            />
            <Tooltip
              formatter={(value) => [`${Number(value).toFixed(2)}%`, 'ROI']}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E8E5DD',
                boxShadow: '0 8px 20px rgba(28,36,32,0.06)',
              }}
            />
            <Bar dataKey="roi" fill="#173F35" radius={[5, 5, 0, 0]} maxBarSize={56} name="ROI">
              <LabelList
                dataKey="roi"
                position="top"
                formatter={formatAxisPercent}
                style={{ fill: '#1C1C1C', fontSize: 10, fontWeight: 600 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </section>
  );
}
