export function normalizeRecommendationStatus(value) {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'applied') return 'Applied';
  if (v === 'dismissed') return 'Dismissed';
  return 'Pending';
}

export function getRecommendationStatusLabel(isApplied, rawStatus) {
  if (isApplied) return 'Applied';
  return normalizeRecommendationStatus(rawStatus);
}
