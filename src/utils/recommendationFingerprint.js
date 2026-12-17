function getNumericValue(...values) {
  const value = values.find((candidate) =>
    candidate !== null && candidate !== undefined && candidate !== '',
  );
  if (value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function deduplicateRecommendations(recommendations, channelData = [], campaignData = []) {
  const seen = new Set();
  return recommendations.filter((recommendation) => {
    const channel = String(recommendation?.channel || '').trim().toLowerCase();
    const campaign = String(
      recommendation?.campaign ||
      recommendation?.campaign_name ||
      recommendation?.campaignName ||
      '',
    ).trim().toLowerCase();
    const campaignMetrics = campaign && campaignData.find(
      (item) =>
        String(item?.campaign || '').trim().toLowerCase() === campaign &&
        (!item?.channel || String(item.channel).trim().toLowerCase() === channel),
    );
    const metrics = campaignMetrics || channelData.find(
      (item) => String(item?.channel || '').trim().toLowerCase() === channel,
    );
    const spend = getNumericValue(metrics?.spend);
    const revenue = getNumericValue(metrics?.revenue);
    const roi = getNumericValue(metrics?.roi) ??
      (spend !== null && spend > 0 && revenue !== null
        ? ((revenue - spend) / spend) * 100
        : null);
    const conversions = getNumericValue(metrics?.conversions);
    if (!channel || (roi === null && spend === null && conversions === null)) return true;

    const fingerprint = JSON.stringify([channel, roi, spend, conversions]);
    if (seen.has(fingerprint)) {
      console.warn('Duplicate recommendation filtered', {
        title: recommendation?.title || recommendation?.action || '',
        channel,
        roi,
        spend,
        conversions,
      });
      return false;
    }

    seen.add(fingerprint);
    return true;
  });
}
