import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const ANALYZE_REQUEST_TIMEOUT_MS = 90_000;
const ASK_REQUEST_TIMEOUT_MS = 90_000;
const AI_HEALTH_TIMEOUT_MS = 5_000;

const client = axios.create({
  baseURL: API_BASE,
  headers: {
    Accept: 'application/json',
  },
});

function getErrorMessage(error, fallback) {
  const message =
    error?.response?.data?.error ||
    error?.response?.data?.detail ||
    error?.response?.data?.message ||
    error?.message ||
    fallback;
  return typeof message === 'string' ? message : fallback;
}

export async function uploadCSV(file) {
  try {
    const formData = new FormData();
    formData.append('file', file);

    const response = await client.post('/api/upload', formData);
    console.log('Upload response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Upload error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to upload CSV file.'));
  }
}

export async function analyzeFile(file, { timeoutMs = ANALYZE_REQUEST_TIMEOUT_MS, market } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const formData = new FormData();
    formData.append('file', file);
    if (market) formData.append('market', market);

    console.log('Analyze file request:', { name: file?.name, size: file?.size, market });
    const response = await client.post('/api/analyze', formData, {
      signal: controller.signal,
    });
    console.log('Analyze file response:', response.data);
    return response.data;
  } catch (error) {
    if (error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') {
      throw new Error('Request timed out, please try again.');
    }
    console.error('Analyze file error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to analyze file.'));
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function analyzeData(data, { market } = {}) {
  try {
    const payload = market ? { data, market } : { data };
    console.log('Analyze request payload:', payload);
    const response = await client.post('/api/analyze', JSON.stringify(payload));
    console.log('Analyze response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Analyze error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to analyze data.'));
  }
}

export async function askQuestion(question, { market, analysis, history, compare_data, signal } = {}) {
  try {
    const payload = { question, market, analysis, history, compare_data };
    console.log('Ask request payload:', payload);
    const requestConfig = {
      headers: { 'Content-Type': 'application/json' },
      timeout: ASK_REQUEST_TIMEOUT_MS,
    };
    if (signal) requestConfig.signal = signal;
    const response = await client.post('/api/ask', JSON.stringify(payload), requestConfig);
    console.log('Ask response:', response.data);
    return response.data;
  } catch (error) {
    if (
      error?.name === 'AbortError' ||
      error?.name === 'CanceledError' ||
      error?.code === 'ERR_CANCELED'
    ) {
      console.warn('Ask request canceled.');
      const canceledError = new Error('Ask request canceled.');
      canceledError.name = 'AbortError';
      canceledError.code = 'ERR_CANCELED';
      throw canceledError;
    }
    console.error('Ask error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'AI unavailable'));
  }
}

export async function checkAiHealth() {
  try {
    const response = await client.get('/health', { timeout: AI_HEALTH_TIMEOUT_MS });
    return response.data;
  } catch (error) {
    console.error('AI health check error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'AI health check failed.'));
  }
}

export async function saveAnalysis(analysis) {
  try {
    const response = await client.post('/api/analysis/save', JSON.stringify(analysis), {
      headers: { 'Content-Type': 'application/json' },
    });
    return response.data;
  } catch (error) {
    console.error('Save analysis error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to save analysis.'));
  }
}

export async function getLatestAnalysis(userId = 'demo-user') {
  try {
    const response = await client.get('/api/analysis/latest', {
      params: { user_id: userId },
    });
    return response.data;
  } catch (error) {
    console.error('Latest analysis error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to load the latest analysis.'));
  }
}

export async function getAnalysisHistory(userId = 'demo-user') {
  try {
    const response = await client.get('/api/analysis/history', {
      params: { user_id: userId },
    });
    return response.data;
  } catch (error) {
    console.error('Analysis history error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to load analysis history.'));
  }
}

export async function deleteAnalysis(analysisId, userId = 'demo-user') {
  try {
    const response = await client.delete(
      `/api/analyses/${encodeURIComponent(analysisId)}`,
      { params: { user_id: userId } },
    );
    return response.data;
  } catch (error) {
    console.error('Delete analysis error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Could not delete analysis.'));
  }
}

export async function getRecommendations(insights, data = null, market = null) {
  try {
    if (insights == null && data == null) {
      throw new Error('No insights to generate recommendations');
    }

    const body = insights != null ? { insights, ...(market ? { market } : {}) } : { data };
    console.log('Recommendations request payload:', body);

    const response = await client.post('/api/recommendations', JSON.stringify(body), {
      headers: { 'Content-Type': 'application/json' },
    });
    console.log('Recommendations response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Recommendations error:', error?.response?.data || error);
    if (error instanceof Error && error.message === 'No insights to generate recommendations') {
      throw error;
    }
    throw new Error(getErrorMessage(error, 'Failed to fetch recommendations.'));
  }
}

export async function generateMarketIcpProfile({ market, analysis }) {
  try {
    const response = await client.post(
      '/api/recommendations/icp',
      JSON.stringify({ market, analysis }),
      { headers: { 'Content-Type': 'application/json' } },
    );
    return response.data;
  } catch (error) {
    console.error('Market ICP error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to generate the market ICP.'));
  }
}

export async function getAppliedRecommendations(userId = 'demo-user') {
  try {
    const response = await client.get('/api/recommendations/applied', {
      params: { user_id: userId },
    });
    console.log('Applied recommendations response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Applied recommendations error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to fetch applied recommendations.'));
  }
}

export async function saveRecommendationStatus({
  analysisId,
  recommendationId,
  status,
  userId = 'demo-user',
}) {
  try {
    const response = await client.post('/api/recommendations/status', JSON.stringify({
      analysis_id: analysisId,
      recommendation_id: recommendationId,
      status,
      user_id: userId,
    }), {
      headers: { 'Content-Type': 'application/json' },
    });
    return response.data;
  } catch (error) {
    console.error('Save recommendation status error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to save recommendation status.'));
  }
}

export async function getRecommendationStatuses(analysisId, userId = 'demo-user') {
  try {
    const response = await client.get('/api/recommendations/status', {
      params: { analysis_id: analysisId, user_id: userId },
    });
    return response.data;
  } catch (error) {
    console.error('Load recommendation statuses error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to load recommendation statuses.'));
  }
}

export async function applyRecommendation(recommendation, userId = 'demo-user') {
  try {
    const payload = {
      ...recommendation,
      user_id: userId,
    };
    const response = await client.post('/api/recommendations/apply', JSON.stringify(payload), {
      headers: { 'Content-Type': 'application/json' },
    });
    console.log('Apply recommendation response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Apply recommendation error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to apply recommendation.'));
  }
}

export async function getSampleInsights({ market } = {}) {
  try {
    const response = await client.get('/api/analyze/sample', {
      params: market ? { market } : undefined,
    });
    console.log('Sample insights response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Sample insights error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to load sample insights.'));
  }
}

export async function exportRecommendations({ format = 'csv', status = 'all', userId = 'demo-user' } = {}) {
  try {
    const response = await client.get('/api/export', {
      params: { format, status, user_id: userId },
      responseType: 'blob',
    });
    return response;
  } catch (error) {
    // When responseType is blob, error body may be a Blob
    const blob = error?.response?.data;
    if (blob instanceof Blob) {
      try {
        const text = await blob.text();
        const parsed = JSON.parse(text);
        throw new Error(parsed?.error || parsed?.message || 'Export failed, try again');
      } catch (parseError) {
        if (parseError instanceof Error && parseError.message && parseError.message !== 'Export failed, try again') {
          // if JSON parse failed we fall through
        }
      }
    }
    throw new Error(getErrorMessage(error, 'Export failed, try again'));
  }
}

export { API_BASE };
