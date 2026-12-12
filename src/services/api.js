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

export async function analyzeFile(file) {
  try {
    const formData = new FormData();
    formData.append('file', file);

    console.log('Analyze file request:', { name: file?.name, size: file?.size });
    const response = await client.post('/api/analyze', formData);
    console.log('Analyze file response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Analyze file error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to analyze file.'));
  }
}

export async function analyzeData(data) {
  try {
    console.log('Analyze request payload:', { data });
    const response = await client.post('/api/analyze', JSON.stringify({ data }));
    console.log('Analyze response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Analyze error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to analyze data.'));
  }
}

export async function getRecommendations(insights) {
  try {
    const response = await client.post('/api/recommendations', JSON.stringify({ insights }));
    console.log('Recommendations response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Recommendations error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to fetch recommendations.'));
  }
}

export async function getSampleInsights() {
  try {
    const response = await client.get('/api/analyze/sample');
    console.log('Sample insights response:', response.data);
    return response.data;
  } catch (error) {
    console.error('Sample insights error:', error?.response?.data || error);
    throw new Error(getErrorMessage(error, 'Failed to load sample insights.'));
  }
}

export { API_BASE };
