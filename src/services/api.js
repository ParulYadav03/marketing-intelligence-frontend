import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const client = axios.create({
  baseURL: API_BASE,
  headers: {
    Accept: 'application/json',
  },
});

function getErrorMessage(error, fallback) {
  const message =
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

    const response = await client.post('/api/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to upload CSV file.'));
  }
}

export async function analyzeData(data) {
  try {
    const response = await client.post('/api/analyze', { data });
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to analyze data.'));
  }
}

export async function getRecommendations(insights) {
  try {
    const response = await client.post('/api/recommendations', { insights });
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to fetch recommendations.'));
  }
}

export async function getSampleInsights() {
  try {
    const response = await client.get('/api/analyze/sample');
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Failed to load sample insights.'));
  }
}

export { API_BASE };
