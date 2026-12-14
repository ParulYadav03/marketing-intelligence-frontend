export const mockInsights = {
  kpis: {
    totalSpend: 45200,
    totalRevenue: 128500,
    roi: 184,
    avgCtr: 3.2,
  },
  channelData: [
    { channel: 'Meta', spend: 18000, revenue: 52000 },
    { channel: 'Google', spend: 15000, revenue: 41000 },
    { channel: 'Email', spend: 5200, revenue: 21000 },
    { channel: 'LinkedIn', spend: 7000, revenue: 14500 },
  ],
  weeklyTrend: [
    { date: 'Apr 1', spend: 5200, revenue: 14200 },
    { date: 'Apr 2', spend: 6100, revenue: 16800 },
    { date: 'Apr 3', spend: 5800, revenue: 15900 },
    { date: 'Apr 4', spend: 7000, revenue: 19500 },
    { date: 'Apr 5', spend: 6400, revenue: 18200 },
    { date: 'Apr 6', spend: 7300, revenue: 21400 },
    { date: 'Apr 7', spend: 7400, revenue: 22500 },
  ],
  bestChannel: 'Meta',
  worstChannel: 'LinkedIn',
};
