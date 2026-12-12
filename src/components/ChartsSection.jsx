import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const axisTick = { fill: '#6B7280', fontSize: 12 };
const gridStroke = '#E8E5DD';

function formatMoney(value) {
  return `$${Number(value).toLocaleString()}`;
}

function ChartCard({ title, subtitle, insight, children }) {
  return (
    <article className="card fade-in p-5 sm:p-6">
      <div className="mb-5 space-y-1.5">
        <h3 className="text-lg font-semibold text-text">{title}</h3>
        <p className="text-sm text-muted">{subtitle}</p>
      </div>
      <div className="h-[300px] w-full">{children}</div>
      <p className="mt-4 rounded-xl bg-background px-4 py-3 text-sm text-muted">
        <span className="font-semibold text-text">Simple takeaway: </span>
        {insight}
      </p>
    </article>
  );
}

export default function ChartsSection({ channelData, weeklyTrend, bestChannel, worstChannel }) {
  return (
    <section className="grid gap-6 xl:grid-cols-2">
      <ChartCard
        title="Revenue by Channel"
        subtitle={`What this means: ${bestChannel} is giving highest revenue.`}
        insight={`${bestChannel} is bringing the most money right now. ${worstChannel} is the lowest, so it may need better targeting or a smaller budget.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={channelData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={gridStroke} strokeDasharray="4 4" vertical={false} />
            <XAxis dataKey="channel" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={formatMoney} width={72} />
            <Tooltip
              cursor={{ fill: '#F7F6F2' }}
              formatter={(value) => formatMoney(value)}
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
        title="Spend vs Revenue (Last 7 Days)"
        subtitle="What this means: Revenue is staying above spend across the week."
        insight="When the revenue line stays above the spend line, your marketing is earning more than it costs. This is a healthy sign."
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={weeklyTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={gridStroke} strokeDasharray="4 4" vertical={false} />
            <XAxis dataKey="date" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={formatMoney} width={72} />
            <Tooltip
              formatter={(value, name) => [formatMoney(value), name]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #E8E5DD',
                boxShadow: '0 8px 20px rgba(28,36,32,0.06)',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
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
