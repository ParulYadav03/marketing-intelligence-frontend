export function createAnalysisScopeId() {
  const randomId = globalThis.crypto?.randomUUID?.();
  return randomId || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function getAnalysisScope(analysis) {
  const existingId = analysis?.client_analysis_id ?? analysis?.analysis_id ?? analysis?.id;
  if (existingId !== null && existingId !== undefined && String(existingId)) {
    return String(existingId);
  }

  const serialized = JSON.stringify(analysis ?? {});
  let hash = 2166136261;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `legacy-${(hash >>> 0).toString(36)}`;
}

export function scopeRecommendationId(analysisScope, recommendationId) {
  return `${analysisScope}::${recommendationId}`;
}

export function getRecommendationIdsForScope(recommendationIds, analysisScope) {
  const prefix = `${analysisScope}::`;
  return [
    ...new Set(
      (Array.isArray(recommendationIds) ? recommendationIds : [])
        .map(String)
        .filter((recommendationId) => recommendationId.startsWith(prefix))
        .map((recommendationId) => recommendationId.slice(prefix.length))
        .filter(Boolean),
    ),
  ];
}
