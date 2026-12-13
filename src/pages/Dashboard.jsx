import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChartsSection from '../components/ChartsSection';
import KpiCards from '../components/KpiCards';
import RecommendationsSection from '../components/RecommendationsSection';
import StepIndicator from '../components/StepIndicator';
import UploadSection from '../components/UploadSection';
import {
  analyzeFile,
  getLatestAnalysis,
  getRecommendations,
  getSampleInsights,
} from '../services/api';
import { mockInsights, mockRecommendations } from '../utils/mockData';

const STEP_COPY = {
  1: {
    kicker: 'Step 1 of 3 - Let’s start by uploading your file',
    title: 'Upload your data',
    description:
      'Start with a CSV export so we can prepare performance insights for your marketing campaigns.',
  },
  2: {
    kicker: 'Step 2 of 3 - Here’s what your data is saying',
    title: 'Performance insights',
    description:
      'These numbers show how your channels performed and where your money worked best.',
  },
  3: {
    kicker: 'Step 3 of 3 - Turn insights into action',
    title: 'Recommendations',
    description:
      'Actionable recommendations will appear here after insights are available.',
  },
};

const USER_ID = 'demo-user';
const LAST_ANALYSIS_KEY = `lastAnalysis:${USER_ID}`;

function safeParse(json) {
  try {
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

function getStoredAnalysis() {
  return (
    safeParse(localStorage.getItem(LAST_ANALYSIS_KEY)) ||
    safeParse(localStorage.getItem('lastAnalysis')) ||
    safeParse(localStorage.getItem('lastInsights'))
  );
}

function storeAnalysis(analysis) {
  if (!analysis) return;
  const value = JSON.stringify(analysis);
  localStorage.setItem(LAST_ANALYSIS_KEY, value);
  localStorage.setItem('lastAnalysis', value);
  localStorage.setItem('lastInsights', value);
}

function normalizeInsights(payload) {
  const src = payload?.insights ?? payload ?? {};
  const raw = src?.kpis ?? src ?? {};

  const kpis = {
    totalSpend: raw.total_spend ?? raw.totalSpend ?? 0,
    totalRevenue: raw.total_revenue ?? raw.totalRevenue ?? 0,
    roi: raw.roi ?? 0,
    ctr: raw.ctr ?? raw.avg_ctr ?? raw.avgCTR ?? raw.avgCtr ?? 0,
    cpc: raw.cpc ?? raw.avg_cpc ?? 0,
    conversions: raw.total_conversions ?? raw.conversions ?? 0,
    clicks: raw.total_clicks ?? raw.clicks ?? 0,
    impressions: raw.total_impressions ?? raw.impressions ?? 0,
    costPerConversion: raw.cost_per_conversion ?? raw.costPerConversion ?? 0,
  };

  const channelSource =
    src.channel_breakdown ??
    src.channelBreakdown ??
    src.channelData ??
    src.channel_data ??
    src.channels ??
    [];

  const channelData = Array.isArray(channelSource)
    ? channelSource.map((item) => ({
        channel: item.channel ?? item.name ?? 'Unknown',
        spend: Number(item.spend ?? item.total_spend ?? 0),
        revenue: Number(item.revenue ?? item.total_revenue ?? 0),
        conversions: Number(item.conversions ?? item.total_conversions ?? 0),
        roi: Number(item.roi ?? 0),
        clicks: Number(item.clicks ?? item.total_clicks ?? 0),
      }))
    : [];

  const trendSource = src.weeklyTrend ?? src.weekly_trend ?? src.trend ?? src.daily_trend ?? [];
  const weeklyTrend = Array.isArray(trendSource)
    ? trendSource.map((item) => ({
        date: item.date ?? item.day ?? item.label ?? '',
        spend: Number(item.spend ?? item.total_spend ?? 0),
        revenue: Number(item.revenue ?? item.total_revenue ?? 0),
      }))
    : [];

  const derivedBest =
    channelData.length > 0
      ? [...channelData].sort((a, b) => b.revenue - a.revenue)[0]?.channel
      : null;
  const derivedWorst =
    channelData.length > 0
      ? [...channelData].sort((a, b) => a.revenue - b.revenue)[0]?.channel
      : null;

  return {
    kpis,
    channelData: channelData.length > 0 ? channelData : mockInsights.channelData,
    weeklyTrend: weeklyTrend.length > 0 ? weeklyTrend : mockInsights.weeklyTrend,
    bestChannel: src.bestChannel ?? src.best_channel ?? derivedBest ?? mockInsights.bestChannel,
    worstChannel: src.worstChannel ?? src.worst_channel ?? derivedWorst ?? mockInsights.worstChannel,
  };
}

function normalizeRecommendations(payload) {
  const list = payload?.recommendations ?? payload?.data ?? payload;
  if (Array.isArray(list) && list.length > 0) return list;
  return mockRecommendations;
}

export default function Dashboard({ routeStep = 1 }) {
  const navigate = useNavigate();
  const location = useLocation();

  // Lazy init from localStorage so refresh on /results or /recommendations doesn't flash to upload.
  const [analysisRaw, setAnalysisRaw] = useState(() => getStoredAnalysis());
  const [insights, setInsights] = useState(() => {
    const stored = getStoredAnalysis();
    return stored ? normalizeInsights(stored) : null;
  });
  const [selectedFile, setSelectedFile] = useState(() => {
    const stored = getStoredAnalysis();
    return stored ? { name: stored?.file_name || stored?.filename || 'Previous analysis', size: 0 } : null;
  });
  const [uploadError, setUploadError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationsSummary, setRecommendationsSummary] = useState(null);
  const [restoring, setRestoring] = useState(false);

  const activeStep = routeStep;
  const hasAnalysis = Boolean(analysisRaw && insights);

  const completedSteps = useMemo(() => {
    const done = [];
    if (hasAnalysis || selectedFile) done.push(1);
    if (hasAnalysis) done.push(2);
    return done;
  }, [hasAnalysis, selectedFile]);

  // Restore analysis on /results or /recommendations if missing (refresh/direct link).
  useEffect(() => {
    if (activeStep === 1) return;
    if (analysisRaw && insights) return;

    let cancelled = false;
    const restore = async () => {
      setRestoring(true);
      try {
        const local = getStoredAnalysis();
        if (local) {
          if (!cancelled) {
            setAnalysisRaw(local);
            setInsights(normalizeInsights(local));
            setSelectedFile((prev) => prev || { name: local?.file_name || local?.filename || 'Previous analysis', size: 0 });
          }
          return;
        }

        // Try backend latest analysis
        const latest = await getLatestAnalysis(USER_ID);
        const payload = latest?.analysis ?? latest?.data ?? latest;
        const normalized = normalizeInsights(payload);
        const hasUsefulData =
          payload && (payload.kpis || payload.channel_breakdown || payload.insights || normalized?.kpis);

        if (hasUsefulData) {
          if (!cancelled) {
            setAnalysisRaw(payload);
            setInsights(normalized);
            setSelectedFile((prev) => prev || { name: payload?.file_name || 'Previous analysis', size: 0 });
            storeAnalysis(payload);
          }
          return;
        }

        if (!cancelled) navigate('/', { replace: true });
      } catch (error) {
        console.warn('No persisted analysis found, redirecting to upload:', error);
        if (!cancelled) navigate('/', { replace: true });
      } finally {
        if (!cancelled) setRestoring(false);
      }
    };

    restore();
    return () => {
      cancelled = true;
    };
  }, [activeStep, analysisRaw, insights, navigate]);

  // Load recommendations when on /recommendations.
  useEffect(() => {
    if (activeStep !== 3) return;
    const insightsForRecs = location.state?.insights || analysisRaw || getStoredAnalysis();
    if (!insightsForRecs) return;

    let cancelled = false;
    const load = async () => {
      setLoadingRecommendations(true);
      try {
        console.log('Sending to recommendations:', insightsForRecs);
        const result = await getRecommendations(insightsForRecs);
        if (!cancelled) {
          setRecommendations(normalizeRecommendations(result));
          setRecommendationsSummary(result?.summary ?? null);
        }
      } catch (error) {
        console.error('Recommendations load error:', error);
        if (!cancelled) {
          setRecommendations([]);
          setRecommendationsSummary(null);
        }
      } finally {
        if (!cancelled) setLoadingRecommendations(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [activeStep, analysisRaw, location.state]);

  const handleFileSelect = (file) => {
    setUploadError('');
    setSelectedFile(file);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setUploadError('');
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setUploadError('Please upload CSV first');
      return;
    }

    setUploadError('');
    setLoading(true);
    try {
      const analysisResult = await analyzeFile(selectedFile);
      console.log('Analyze result (dashboard):', analysisResult);

      const normalizedInsights = normalizeInsights(analysisResult);
      setAnalysisRaw(analysisResult);
      setInsights(normalizedInsights);
      setRecommendations([]);
      setRecommendationsSummary(null);
      storeAnalysis(analysisResult);

      // URL-based navigation (not state-only)
      navigate('/results');
    } catch (error) {
      console.error('Analyze flow error:', error);
      setUploadError(error.message || 'Something went wrong while analyzing your data.');
    } finally {
      setLoading(false);
    }
  };

  const handleUseSampleData = async () => {
    setUploadError('');
    setLoading(true);
    try {
      const sampleResult = await getSampleInsights();
      console.log('Sample insights result:', sampleResult);
      const normalizedInsights = normalizeInsights(sampleResult);

      setAnalysisRaw(sampleResult);
      setInsights(normalizedInsights);
      setRecommendations([]);
      setRecommendationsSummary(null);
      setSelectedFile({ name: 'sample-data.csv', size: 0 });
      storeAnalysis(sampleResult);

      navigate('/results');
    } catch (error) {
      console.error('Sample data error:', error);
      setUploadError(error.message || 'Failed to load sample insights.');
    } finally {
      setLoading(false);
    }
  };

  const handleStepChange = (stepId) => {
    if (stepId === 1) navigate('/');
    if (stepId === 2) {
      if (hasAnalysis || getStoredAnalysis()) navigate('/results');
    }
    if (stepId === 3) {
      if (hasAnalysis || getStoredAnalysis()) navigate('/recommendations');
    }
  };

  const handleStartOver = () => {
    setSelectedFile(null);
    setUploadError('');
    setAnalysisRaw(null);
    setInsights(null);
    setRecommendations([]);
    setRecommendationsSummary(null);
    setLoading(false);
    setLoadingRecommendations(false);
    navigate('/');
  };

  const step = STEP_COPY[activeStep] || STEP_COPY[1];
  const displayInsights = insights || mockInsights;
  const displayRecommendations = recommendations.length > 0 ? recommendations : [];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-8">
      <div className="card fade-in p-5 sm:p-6">
        <StepIndicator
          currentStep={activeStep}
          completedSteps={completedSteps}
          onStepChange={handleStepChange}
        />
      </div>

      <section className="fade-in space-y-2">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">
          {step.kicker}
        </p>
        <h1 className="text-[28px] font-bold leading-tight text-text">{step.title}</h1>
        <p className="max-w-2xl text-base text-muted">{step.description}</p>
      </section>

      {activeStep === 1 && (
        <div className="fade-in">
          <UploadSection
            selectedFile={selectedFile}
            error={uploadError}
            onFileSelect={handleFileSelect}
            onClear={handleClearFile}
            onAnalyze={handleAnalyze}
            onError={setUploadError}
            loading={loading}
            onUseSampleData={handleUseSampleData}
          />

          <div className="mx-auto mt-6 flex w-full max-w-[600px] items-center justify-between gap-4 border-t border-border pt-5">
            <p className="text-sm text-muted">
              {loading
                ? 'Analyzing your data. This may take a moment...'
                : selectedFile
                  ? 'File is ready. You can continue to insights.'
                  : 'Upload a file to unlock the next step.'}
            </p>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!selectedFile || loading}
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors disabled:cursor-not-allowed disabled:text-muted"
            >
              {loading ? 'Analyzing...' : 'Next: See your performance insights'}
              {!loading && <ArrowRight size={16} />}
            </button>
          </div>
        </div>
      )}

      {activeStep === 2 && (
        <div className="fade-in space-y-6">
          {restoring ? (
            <div className="card p-10 text-center text-sm text-muted">Loading analysis...</div>
          ) : !hasAnalysis ? (
            <div className="card mx-auto flex w-full max-w-xl flex-col items-center gap-4 p-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Sparkles size={28} />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-text">Please upload a file first</h2>
                <p className="text-sm text-muted">We need your marketing data before we can show insights.</p>
              </div>
              <button type="button" className="btn-primary" onClick={() => navigate('/')}>
                <ArrowLeft size={18} />
                Back to Upload
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="rounded-xl border border-border bg-white px-4 py-2 text-sm text-muted">
                  Showing insights for{' '}
                  <span className="font-semibold text-text">{selectedFile?.name || 'Previous analysis'}</span>
                </div>
                <button type="button" className="btn-secondary" onClick={() => navigate('/')}>
                  <ArrowLeft size={18} />
                  Back to Upload
                </button>
              </div>

              <KpiCards kpis={displayInsights.kpis} />
              <ChartsSection
                channelData={displayInsights.channelData}
                weeklyTrend={displayInsights.weeklyTrend}
                bestChannel={displayInsights.bestChannel}
                worstChannel={displayInsights.worstChannel}
              />

              <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">
                  Ready for the next step? Get simple actions based on these results.
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => navigate('/recommendations')}
                >
                  Next: See AI Recommendations
                  <ArrowRight size={18} />
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {activeStep === 3 && (
        <div className="fade-in space-y-4">
          <div>
            <button
              type="button"
              onClick={() => navigate('/results')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
            >
              <ArrowLeft size={16} />
              Back to Insights
            </button>
          </div>

          {restoring || loadingRecommendations ? (
            <div className="card p-10 text-center text-sm text-muted">Loading recommendations...</div>
          ) : !hasAnalysis ? (
            <div className="card mx-auto flex w-full max-w-xl flex-col items-center gap-4 p-10 text-center">
              <p className="text-base font-semibold text-text">Please analyze data first</p>
              <p className="text-sm text-muted">We need an analysis before generating recommendations.</p>
              <button type="button" className="btn-primary" onClick={() => navigate('/')}>
                Back to Upload
              </button>
            </div>
          ) : (
            <RecommendationsSection
              recommendations={displayRecommendations.length > 0 ? displayRecommendations : mockRecommendations}
              summary={recommendationsSummary}
              onStartOver={handleStartOver}
              onBack={() => navigate('/results')}
            />
          )}
        </div>
      )}
    </main>
  );
}
