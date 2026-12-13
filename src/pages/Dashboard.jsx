import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChartsSection from '../components/ChartsSection';
import KpiCards from '../components/KpiCards';
import RecommendationsSection from '../components/RecommendationsSection';
import StepIndicator from '../components/StepIndicator';
import UploadSection from '../components/UploadSection';
import {
  analyzeFile,
  getRecommendations,
  getSampleInsights,
} from '../services/api';
import {
  getLatestAnalysisFromDb,
  getLatestUploadedFileFromDb,
  saveAnalysisToDb,
  saveUploadedFileToDb,
} from '../services/supabaseDb';
import { isSupabaseConfigured } from '../services/supabase';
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
const UPLOADED_FILE_KEY = `uploadedFile:${USER_ID}`;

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

function isValidAnalysis(analysis) {
  if (!analysis || typeof analysis !== 'object' || Array.isArray(analysis)) return false;

  const src = analysis?.insights ?? analysis ?? {};
  const kpis = src?.kpis ?? analysis?.kpis ?? null;
  const channelBreakdown =
    src?.channel_breakdown ?? src?.channelBreakdown ?? analysis?.channel_breakdown ?? analysis?.channelBreakdown;
  const insightsList = src?.insights ?? analysis?.insights;
  const summary = src?.summary ?? analysis?.summary;

  const hasKpis =
    kpis &&
    typeof kpis === 'object' &&
    Object.keys(kpis).length > 0;
  const hasChannels = Array.isArray(channelBreakdown) && channelBreakdown.length > 0;
  const hasInsights = Array.isArray(insightsList) ? insightsList.length > 0 : Boolean(insightsList && typeof insightsList === 'object' && Object.keys(insightsList).length > 0);
  const hasSummary = summary && typeof summary === 'object' && Object.keys(summary).length > 0;

  return Boolean(hasKpis || hasChannels || hasInsights || hasSummary);
}

function storeAnalysis(analysis) {
  if (!analysis) return;
  const value = JSON.stringify(analysis);
  localStorage.setItem(LAST_ANALYSIS_KEY, value);
  localStorage.setItem('lastAnalysis', value);
  localStorage.setItem('lastInsights', value);
}

function getStoredUploadedFileMeta() {
  return safeParse(localStorage.getItem(UPLOADED_FILE_KEY));
}

function clearStoredUploadedFile() {
  localStorage.removeItem(UPLOADED_FILE_KEY);
}

function restoreFileFromStorage() {
  const stored = getStoredUploadedFileMeta();
  if (!stored || typeof stored.content !== 'string' || !stored.name) return null;
  if (stored.content.length === 0) return null;

  try {
    return new File([stored.content], stored.name, {
      type: stored.type || 'text/csv',
      lastModified: stored.lastModified || Date.now(),
    });
  } catch (error) {
    console.warn('Failed to restore file from storage:', error);
    return null;
  }
}

async function persistUploadedFile(file) {
  try {
    const content = await file.text();
    const payload = {
      name: file.name,
      size: file.size,
      type: file.type || 'text/csv',
      lastModified: file.lastModified || Date.now(),
      content,
      uploadedAt: new Date().toISOString(),
    };
    localStorage.setItem(UPLOADED_FILE_KEY, JSON.stringify(payload));
    return content;
  } catch (error) {
    console.warn('Failed to save uploaded file content to localStorage:', error);
    return null;
  }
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
  // Only treat as "analyzed" if the stored analysis is VALID.
  const [analysisRaw, setAnalysisRaw] = useState(() => {
    const stored = getStoredAnalysis();
    return isValidAnalysis(stored) ? stored : null;
  });
  const [insights, setInsights] = useState(() => {
    const stored = getStoredAnalysis();
    return isValidAnalysis(stored) ? normalizeInsights(stored) : null;
  });

  // IMPORTANT: do NOT create a fake "Previous analysis" 0B file.
  // If a VALID analysis exists, user should be on /results (redirect effect handles it).
  // If NOT analyzed, restore the real uploaded file (Supabase first, then local cache) in effect.
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState('');

  const [uploadError, setUploadError] = useState('');
  const [fileInvalid, setFileInvalid] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [recommendations, setRecommendations] = useState([]);
  const [recommendationsSummary, setRecommendationsSummary] = useState(null);
  const [restoring, setRestoring] = useState(false);

  const activeStep = routeStep;
  const hasAnalysis = Boolean(isValidAnalysis(analysisRaw) && insights);
  const didInitialRedirect = useRef(false);
  const userTouchedFileRef = useRef(false);

  const completedSteps = useMemo(() => {
    const done = [];
    if (hasAnalysis || selectedFile) done.push(1);
    if (hasAnalysis) done.push(2);
    return done;
  }, [hasAnalysis, selectedFile]);

  // If user lands on upload route after refresh and a VALID completed analysis exists, go to results.
  // IMPORTANT: Do NOT redirect just because an uploaded file exists. File != Analysis.
  useEffect(() => {
    if (activeStep !== 1) return;
    if (didInitialRedirect.current) return;
    didInitialRedirect.current = true;

    const stored = getStoredAnalysis();
    if (isValidAnalysis(stored)) {
      navigate('/results', { replace: true });
      return;
    }

    // No valid analysis: restore uploaded file (prefer Supabase, then local cache)
    let cancelled = false;
    const restoreUploadedFile = async () => {
      if (userTouchedFileRef.current) return;

      if (isSupabaseConfigured) {
        try {
          const row = await getLatestUploadedFileFromDb(USER_ID);
          if (!cancelled && row?.file_content && row?.file_name) {
            const restored = new File([row.file_content], row.file_name, {
              type: row.file_type || 'text/csv',
              lastModified: Date.now(),
            });
            setSelectedFile(restored);
            setFileContent(row.file_content);
            // refresh local cache
            localStorage.setItem(
              UPLOADED_FILE_KEY,
              JSON.stringify({
                name: row.file_name,
                size: row.file_size ?? restored.size,
                type: row.file_type || 'text/csv',
                lastModified: Date.now(),
                content: row.file_content,
                uploadedAt: row.created_at || new Date().toISOString(),
              }),
            );
            return;
          }
        } catch (error) {
          console.error('Failed to restore uploaded file from Supabase:', error);
        }
      } else {
        console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
      }

      // Local cache fallback
      const localFile = restoreFileFromStorage();
      if (!cancelled && localFile) {
        setSelectedFile(localFile);
        setFileContent(getStoredUploadedFileMeta()?.content || '');
      }
    };

    restoreUploadedFile();
    return () => {
      cancelled = true;
    };
  }, [activeStep, navigate, selectedFile, fileContent]);

  // Restore analysis on /results or /recommendations if missing (refresh/direct link).
  // Guard: only show results/recommendations when a VALID analysis exists.
  useEffect(() => {
    if (activeStep === 1) return;
    if (isValidAnalysis(analysisRaw) && insights) return;

    let cancelled = false;
    const restore = async () => {
      setRestoring(true);
      try {
        // Prefer Supabase (source of truth)
        if (isSupabaseConfigured) {
          try {
            const dbRow = await getLatestAnalysisFromDb(USER_ID);
            const payload = dbRow?.raw_response || dbRow?.insights || dbRow;
            if (isValidAnalysis(payload)) {
              if (!cancelled) {
                setAnalysisRaw(payload);
                setInsights(normalizeInsights(payload));
                storeAnalysis(payload);
              }
              return;
            }
          } catch (dbError) {
            console.error('Failed to load latest analysis from Supabase:', dbError);
          }
        } else {
          console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
        }

        // Cache fallback
        const local = getStoredAnalysis();
        if (isValidAnalysis(local)) {
          if (!cancelled) {
            setAnalysisRaw(local);
            setInsights(normalizeInsights(local));
          }
          return;
        }

        // No valid analysis -> go to upload (even if an uploaded file exists).
        if (!cancelled) navigate('/', { replace: true });
      } catch (error) {
        console.warn('No valid analysis found, redirecting to upload:', error);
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
    const insightsForRecs =
      (isValidAnalysis(location.state?.insights) && location.state?.insights) ||
      (isValidAnalysis(analysisRaw) && analysisRaw) ||
      (isValidAnalysis(getStoredAnalysis()) && getStoredAnalysis());
    if (!isValidAnalysis(insightsForRecs)) return;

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
          setUploadError(error.message || 'Failed to load recommendations.');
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

  const handleFileSelect = async (file) => {
    userTouchedFileRef.current = true;
    setUploadError('');
    setFileInvalid(false);
    setSelectedFile(file);
    setRecommendations([]);
    setRecommendationsSummary(null);

    let content = '';
    try {
      content = await file.text();
      setFileContent(content);
    } catch {
      setFileContent('');
      setUploadError('Could not read the selected file. Please try again.');
      return;
    }

    // Cache locally (backup only)
    try {
      localStorage.setItem(
        UPLOADED_FILE_KEY,
        JSON.stringify({
          name: file.name,
          size: file.size,
          type: file.type || 'text/csv',
          lastModified: file.lastModified || Date.now(),
          content,
          uploadedAt: new Date().toISOString(),
        }),
      );
    } catch (error) {
      console.warn('Failed to cache uploaded file locally:', error);
    }

    // Save to Supabase (source of truth)
    if (!isSupabaseConfigured) {
      console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
      return;
    }

    try {
      await saveUploadedFileToDb({
        userId: USER_ID,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || 'text/csv',
        content,
      });
    } catch (error) {
      console.error('Failed to save uploaded file to Supabase:', error);
      setUploadError(error.message || 'Could not save file to Supabase.');
    }
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setFileContent('');
    setUploadError('');
    setFileInvalid(false);
    clearStoredUploadedFile();
  };

  const handleAnalyze = async () => {
    if (loading) return;

    if (!selectedFile || selectedFile.size === 0 || !fileContent) {
      setUploadError('File is empty. Please upload again.');
      return;
    }

    setUploadError('');
    setFileInvalid(false);
    setLoading(true);
    try {
      const analysisResult = await analyzeFile(selectedFile, { timeoutMs: 30000 });
      console.log('Analyze result (dashboard):', analysisResult);

      const normalizedInsights = normalizeInsights(analysisResult);
      setAnalysisRaw(analysisResult);
      setInsights(normalizedInsights);
      setRecommendations([]);
      setRecommendationsSummary(null);
      storeAnalysis(analysisResult); // local cache

      // Save to Supabase (source of truth)
      if (isSupabaseConfigured) {
        try {
          await saveAnalysisToDb({
            userId: USER_ID,
            fileName: selectedFile?.name || null,
            summary: analysisResult?.summary ?? null,
            insights: analysisResult?.insights ?? analysisResult?.kpis ?? null,
            recommendations: analysisResult?.recommendations ?? null,
            rawResponse: analysisResult,
          });
        } catch (dbError) {
          console.error('Failed to save analysis to Supabase:', dbError);
          // Do not block showing results; show a real error.
          setUploadError(dbError.message || 'Could not save analysis to Supabase.');
        }
      } else {
        console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
      }

      // URL-based navigation (not state-only)
      navigate('/results');
    } catch (error) {
      console.error('Analyze flow error:', error);
      const raw = String(error?.message || '');
      const lower = raw.toLowerCase();
      if (lower.includes('missing required columns') || lower.includes('missing columns')) {
        setFileInvalid(true);
        setUploadError(
          'This file is not a marketing file. It is missing: date, campaign, channel, spend, revenue, clicks, conversions, impressions. Please download the Sample CSV and try again.',
        );
      } else if (!navigator.onLine || lower.includes('network error') || lower.includes('failed to fetch')) {
        // File is fine; network failed. Keep file "Ready to analyze" so user can retry.
        setFileInvalid(false);
        setUploadError('No internet connection. Please check your connection and try again.');
      } else {
        // AI/server error - keep file valid so user can retry.
        setFileInvalid(false);
        setUploadError(raw || 'Something went wrong while analyzing your data. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleUseSampleData = async () => {
    if (loading) return;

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
      storeAnalysis(sampleResult); // local cache

      if (isSupabaseConfigured) {
        try {
          await saveAnalysisToDb({
            userId: USER_ID,
            fileName: 'sample-data.csv',
            summary: sampleResult?.summary ?? null,
            insights: sampleResult?.insights ?? sampleResult?.kpis ?? null,
            recommendations: sampleResult?.recommendations ?? null,
            rawResponse: sampleResult,
          });
        } catch (dbError) {
          console.error('Failed to save sample analysis to Supabase:', dbError);
        }
      } else {
        console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in Vercel Env Vars');
      }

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
      if (hasAnalysis || isValidAnalysis(getStoredAnalysis())) navigate('/results');
    }
    if (stepId === 3) {
      if (hasAnalysis || isValidAnalysis(getStoredAnalysis())) navigate('/recommendations');
    }
  };

  const handleStartOver = () => {
    setSelectedFile(null);
    setFileContent('');
    setUploadError('');
    setAnalysisRaw(null);
    setInsights(null);
    setRecommendations([]);
    setRecommendationsSummary(null);
    setLoading(false);
    setLoadingRecommendations(false);
    clearStoredUploadedFile();
    localStorage.removeItem(LAST_ANALYSIS_KEY);
    localStorage.removeItem('lastAnalysis');
    localStorage.removeItem('lastInsights');
    navigate('/');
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
            fileInvalid={fileInvalid}
            onFileSelect={handleFileSelect}
            onClear={handleClearFile}
            onAnalyze={handleAnalyze}
            onError={(msg) => {
              setUploadError(msg);
              setFileInvalid(false);
            }}
            loading={loading}
            onUseSampleData={handleUseSampleData}
          />

          <div className="mx-auto mt-6 flex w-full max-w-[600px] items-center justify-between gap-4 border-t border-border pt-5">
            <p className="text-sm text-muted">
              {loading
                ? 'Analyzing your data. This may take a moment...'
                : selectedFile
                  ? 'File is ready. You can continue to insights.'
                  : 'No file selected. Upload a CSV to continue.'}
            </p>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!selectedFile || loading || fileInvalid}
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
                  <span className="font-semibold text-text">
                    {analysisRaw?.file_name || analysisRaw?.filename || selectedFile?.name || 'Uploaded data'}
                  </span>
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

          {uploadError && (
            <div className="rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
              {uploadError}
            </div>
          )}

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
              recommendations={displayRecommendations}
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
