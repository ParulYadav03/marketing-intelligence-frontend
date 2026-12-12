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
  saveAnalysis,
} from '../services/api';
import { mockInsights, mockRecommendations } from '../utils/mockData';

const USER_ID = 'demo-user';
const ANALYSIS_CACHE_KEY = `lastAnalysis:${USER_ID}`;

function readCachedAnalysis() {
  try {
    const cached = localStorage.getItem(ANALYSIS_CACHE_KEY);
    return cached ? JSON.parse(cached) : null;
  } catch (error) {
    console.warn('Could not read the saved analysis cache:', error);
    return null;
  }
}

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

function PreviewUpload() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [error, setError] = useState('');

  return (
    <div className="fade-in">
      <UploadSection
        selectedFile={selectedFile}
        error={error}
        onFileSelect={(file) => {
          setError('');
          setSelectedFile(file);
        }}
        onClear={() => {
          setSelectedFile(null);
          setError('');
        }}
        onAnalyze={() => {
          if (!selectedFile) {
            setError('Please select a CSV file before continuing.');
          }
        }}
        onError={setError}
      />
    </div>
  );
}

export default function Dashboard({ previewStep = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [cachedAnalysis] = useState(readCachedAnalysis);
  const initialAnalysis = cachedAnalysis?.analysis ?? cachedAnalysis;
  const hasCachedAnalysis = Boolean(initialAnalysis?.kpis);
  const [currentStep, setCurrentStep] = useState(() => (hasCachedAnalysis ? 2 : 1));
  const [selectedFile, setSelectedFile] = useState(() =>
    hasCachedAnalysis
      ? { name: cachedAnalysis?.file_name || 'Saved analysis', size: 0 }
      : null,
  );
  const [uploadError, setUploadError] = useState('');
  const [hasAnalyzed, setHasAnalyzed] = useState(hasCachedAnalysis);
  const [loading, setLoading] = useState(false);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [insights, setInsights] = useState(() =>
    hasCachedAnalysis ? normalizeInsights(initialAnalysis) : null,
  );
  const [analysisRaw, setAnalysisRaw] = useState(hasCachedAnalysis ? initialAnalysis : null);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationsSummary, setRecommendationsSummary] = useState(null);
  const [previewRecommendations, setPreviewRecommendations] = useState(null);
  const [previewRecommendationsSummary, setPreviewRecommendationsSummary] = useState(null);
  const [previewRecError, setPreviewRecError] = useState('');
  const [previewRecLoading, setPreviewRecLoading] = useState(false);

  const storedInsights = useMemo(() => {
    try {
      const fromState = location.state?.insights;
      if (fromState) return fromState;
      const raw = localStorage.getItem('lastInsights');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [location.state]);

  useEffect(() => {
    if (previewStep !== null) return undefined;
    let cancelled = false;

    const restoreAnalysis = (analysis, fileName) => {
      if (!analysis || typeof analysis !== 'object' || !analysis.kpis) return false;
      setAnalysisRaw(analysis);
      setInsights(normalizeInsights(analysis));
      setSelectedFile({ name: fileName || 'Saved analysis', size: 0 });
      setHasAnalyzed(true);
      setCurrentStep(2);
      return true;
    };

    const restore = async () => {
      console.log('[restore] localStorage:', !!cachedAnalysis);

      if (
        restoreAnalysis(
          cachedAnalysis?.analysis ?? cachedAnalysis,
          cachedAnalysis?.file_name,
        )
      ) {
        return;
      }

      try {
        const response = await getLatestAnalysis(USER_ID);
        console.log('[restore] localStorage:', !!cachedAnalysis, '[restore] DB:', response);
        const saved = response?.analysis;
        if (cancelled || !saved) return;

        const analysis = {
          success: true,
          kpis: saved.kpis ?? {},
          channel_breakdown: saved.channel_breakdown ?? [],
          ...(saved.insights && typeof saved.insights === 'object' ? saved.insights : {}),
        };
        restoreAnalysis(analysis, saved.file_name);
        localStorage.setItem(
          ANALYSIS_CACHE_KEY,
          JSON.stringify({ file_name: saved.file_name, analysis }),
        );
      } catch (error) {
        console.warn('Could not restore the latest analysis from Supabase:', error);
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, [cachedAnalysis, previewStep]);

  useEffect(() => {
    if (previewStep !== 3) return;

    const insightsForRecs = location.state?.insights || storedInsights;
    if (!insightsForRecs) {
      // Keep mock preview working when no real insights are available.
      setPreviewRecommendations(null);
      setPreviewRecommendationsSummary(null);
      setPreviewRecError('');
      return;
    }

    let cancelled = false;
    const load = async () => {
      setPreviewRecLoading(true);
      setPreviewRecError('');
      try {
        console.log('Sending to recommendations (preview):', insightsForRecs);
        const result = await getRecommendations(insightsForRecs);
        if (!cancelled) {
          setPreviewRecommendations(normalizeRecommendations(result));
          setPreviewRecommendationsSummary(result?.summary ?? null);
        }
      } catch (error) {
        if (!cancelled) {
          setPreviewRecError(error.message || 'Failed to fetch recommendations.');
        }
      } finally {
        if (!cancelled) setPreviewRecLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [previewStep, location.state, storedInsights]);

  const isPreview = previewStep !== null;
  const activeStep = isPreview ? previewStep : currentStep;

  const completedSteps = useMemo(() => {
    if (isPreview) return [];
    const done = [];
    if (selectedFile) done.push(1);
    if (hasAnalyzed) done.push(2);
    return done;
  }, [isPreview, selectedFile, hasAnalyzed]);

  const canGoToInsights = Boolean(selectedFile) && hasAnalyzed;
  const canGoToRecommendations = hasAnalyzed && Boolean(insights);

  const handleFileSelect = (file) => {
    setUploadError('');
    setSelectedFile(file);
    setHasAnalyzed(false);
    setInsights(null);
    setAnalysisRaw(null);
    setRecommendations([]);
    setRecommendationsSummary(null);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setUploadError('');
    setHasAnalyzed(false);
    setInsights(null);
    setAnalysisRaw(null);
    setRecommendations([]);
    setRecommendationsSummary(null);
    setCurrentStep(1);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setUploadError('Please upload CSV first');
      return;
    }

    setUploadError('');
    setLoading(true);
    try {
      // Send the selected file directly to /api/analyze (full file, not preview rows)
      const analysisResult = await analyzeFile(selectedFile);
      console.log('Analyze result (dashboard):', analysisResult);

      const normalizedInsights = normalizeInsights(analysisResult);
      setAnalysisRaw(analysisResult);
      setInsights(normalizedInsights);
      setRecommendations([]);
      setRecommendationsSummary(null);
      setHasAnalyzed(true);
      setCurrentStep(2);

      localStorage.setItem('lastInsights', JSON.stringify(analysisResult)); // full object
      localStorage.setItem(
        ANALYSIS_CACHE_KEY,
        JSON.stringify({ file_name: selectedFile.name, analysis: analysisResult }),
      );
      void saveAnalysis({
        user_id: USER_ID,
        file_name: selectedFile.name,
        kpis: analysisResult.kpis ?? {},
        channel_breakdown: analysisResult.channel_breakdown ?? [],
        insights: {
          daily_trend: analysisResult.daily_trend ?? [],
          top_campaigns: analysisResult.top_campaigns ?? [],
          insights_text: analysisResult.insights_text ?? [],
        },
      }).catch((error) => console.warn('Analysis was not saved to Supabase:', error));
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
      setHasAnalyzed(true);
      setCurrentStep(2);
      if (!selectedFile) {
        setSelectedFile({ name: 'sample-data.csv', size: 0 });
      }

      localStorage.setItem('lastInsights', JSON.stringify(sampleResult)); // full object
      localStorage.setItem(
        ANALYSIS_CACHE_KEY,
        JSON.stringify({ file_name: selectedFile?.name || 'sample-data.csv', analysis: sampleResult }),
      );
      void saveAnalysis({
        user_id: USER_ID,
        file_name: selectedFile?.name || 'sample-data.csv',
        kpis: sampleResult.kpis ?? {},
        channel_breakdown: sampleResult.channel_breakdown ?? [],
        insights: {
          daily_trend: sampleResult.daily_trend ?? [],
          top_campaigns: sampleResult.top_campaigns ?? [],
          insights_text: sampleResult.insights_text ?? [],
        },
      }).catch((error) => console.warn('Sample analysis was not saved to Supabase:', error));
    } catch (error) {
      console.error('Sample data error:', error);
      setUploadError(error.message || 'Failed to load sample insights.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoToRecommendations = async () => {
    const insightsForRecs = analysisRaw || storedInsights || location.state?.insights;
    if (!insightsForRecs) {
      setUploadError('Please analyze data first.');
      setCurrentStep(1);
      return;
    }

    setUploadError('');
    setLoadingRecommendations(true);
    try {
      // Send FULL analyze response (must include kpis + channel_breakdown)
      console.log('Sending to recommendations:', insightsForRecs);
      const recommendationsResult = await getRecommendations(insightsForRecs);
      console.log('Recommendations result (dashboard):', recommendationsResult);
      setRecommendations(normalizeRecommendations(recommendationsResult));
      setRecommendationsSummary(recommendationsResult?.summary ?? null);
      setCurrentStep(3);
    } catch (error) {
      console.error('Recommendations flow error:', error);
      setUploadError(error.message || 'Failed to fetch recommendations.');
    } finally {
      setLoadingRecommendations(false);
    }
  };

  const handleStepChange = (stepId) => {
    if (isPreview) return;
    if (stepId === 1) setCurrentStep(1);
    if (stepId === 2 && canGoToInsights) setCurrentStep(2);
    if (stepId === 3 && canGoToRecommendations) {
      void handleGoToRecommendations();
    }
  };

  const handleStartOver = () => {
    localStorage.removeItem(ANALYSIS_CACHE_KEY);
    localStorage.removeItem('lastInsights');
    setSelectedFile(null);
    setUploadError('');
    setHasAnalyzed(false);
    setInsights(null);
    setAnalysisRaw(null);
    setRecommendations([]);
    setRecommendationsSummary(null);
    setLoading(false);
    setLoadingRecommendations(false);
    setCurrentStep(1);
    if (isPreview) navigate('/upload');
  };

  const handleBackToInsights = () => {
    if (isPreview) {
      navigate('/insights');
      return;
    }
    setCurrentStep(2);
  };

  const step = STEP_COPY[activeStep] || STEP_COPY[1];
  const displayInsights = insights || mockInsights;
  const displayRecommendations = recommendations.length > 0 ? recommendations : mockRecommendations;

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
          {isPreview ? `Preview - Step ${activeStep} of 3` : step.kicker}
        </p>
        <h1 className="text-[28px] font-bold leading-tight text-text">
          {previewStep === 3 ? 'Recommendations' : step.title}
        </h1>
        <p className="max-w-2xl text-base text-muted">
          {previewStep === 3
            ? 'AI-powered recommendations will appear here.'
            : step.description}
        </p>
      </section>

      {/* Preview routes: render single screen directly with mock data */}
      {previewStep === 1 && <PreviewUpload />}

      {previewStep === 2 && (
        <div className="fade-in space-y-6">
          <KpiCards kpis={mockInsights.kpis} />
          <ChartsSection
            channelData={mockInsights.channelData}
            weeklyTrend={mockInsights.weeklyTrend}
            bestChannel={mockInsights.bestChannel}
            worstChannel={mockInsights.worstChannel}
          />
        </div>
      )}

      {previewStep === 3 && (
        <div className="fade-in space-y-4">
          <div>
            <button
              type="button"
              onClick={handleBackToInsights}
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
            >
              <ArrowLeft size={16} />
              Back to Insights
            </button>
          </div>

          {previewRecLoading ? (
            <div className="card p-10 text-center text-sm text-muted">Loading recommendations...</div>
          ) : previewRecError ? (
            <div className="card mx-auto flex w-full max-w-xl flex-col items-center gap-4 p-10 text-center">
              <p className="text-base font-semibold text-text">Could not load recommendations</p>
              <p className="text-sm text-muted">{previewRecError}</p>
              <button type="button" className="btn-primary" onClick={() => navigate('/upload')}>
                Back to Upload
              </button>
            </div>
          ) : (
            <RecommendationsSection
              recommendations={previewRecommendations || mockRecommendations}
              summary={previewRecommendationsSummary}
              onStartOver={handleStartOver}
              onBack={handleBackToInsights}
            />
          )}
        </div>
      )}

      {/* Default "/" guided flow */}
      {!isPreview && currentStep === 1 && (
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

      {!isPreview && currentStep === 2 && (
        <div className="fade-in space-y-6">
          {!hasAnalyzed ? (
            <div className="card mx-auto flex w-full max-w-xl flex-col items-center gap-4 p-10 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Sparkles size={28} />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-semibold text-text">Please upload a file first</h2>
                <p className="text-sm text-muted">
                  We need your marketing data before we can show insights.
                </p>
              </div>
              <button type="button" className="btn-primary" onClick={() => setCurrentStep(1)}>
                <ArrowLeft size={18} />
                Back to Upload
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="rounded-xl border border-border bg-white px-4 py-2 text-sm text-muted">
                  Showing insights for{' '}
                  <span className="font-semibold text-text">{selectedFile?.name || 'Sample data'}</span>
                </div>
                <button type="button" className="btn-secondary" onClick={() => setCurrentStep(1)}>
                  <ArrowLeft size={18} />
                  Back to Upload
                </button>
                <button type="button" className="btn-secondary" onClick={handleStartOver}>
                  New Upload / Clear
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
                  onClick={handleGoToRecommendations}
                  disabled={loadingRecommendations}
                >
                  {loadingRecommendations ? 'Loading recommendations...' : 'Next: See AI Recommendations'}
                  {!loadingRecommendations && <ArrowRight size={18} />}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {!isPreview && currentStep === 3 && (
        <div className="fade-in space-y-4">
          <div>
            <button
              type="button"
              onClick={handleBackToInsights}
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
            >
              <ArrowLeft size={16} />
              Back to Insights
            </button>
          </div>
          <RecommendationsSection
            recommendations={displayRecommendations}
            summary={recommendationsSummary}
            onStartOver={handleStartOver}
            onBack={handleBackToInsights}
          />
        </div>
      )}
    </main>
  );
}
