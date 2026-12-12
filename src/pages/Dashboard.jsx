import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ChartsSection from '../components/ChartsSection';
import KpiCards from '../components/KpiCards';
import RecommendationsSection from '../components/RecommendationsSection';
import StepIndicator from '../components/StepIndicator';
import UploadSection from '../components/UploadSection';
import { analyzeData, getRecommendations, getSampleInsights, uploadCSV } from '../services/api';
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

function normalizeInsights(payload) {
  const src = payload?.insights ?? payload?.data ?? payload ?? {};
  return {
    kpis: src.kpis ?? src.kpi ?? mockInsights.kpis,
    channelData: src.channelData ?? src.channel_data ?? src.channels ?? mockInsights.channelData,
    weeklyTrend: src.weeklyTrend ?? src.weekly_trend ?? src.trend ?? mockInsights.weeklyTrend,
    bestChannel: src.bestChannel ?? src.best_channel ?? mockInsights.bestChannel,
    worstChannel: src.worstChannel ?? src.worst_channel ?? mockInsights.worstChannel,
  };
}

function normalizeRecommendations(payload) {
  const list = payload?.recommendations ?? payload?.data ?? payload;
  if (Array.isArray(list) && list.length > 0) return list;
  return mockRecommendations;
}

function extractUploadedData(uploadResponse) {
  if (Array.isArray(uploadResponse)) return uploadResponse;
  if (Array.isArray(uploadResponse?.data)) return uploadResponse.data;
  if (Array.isArray(uploadResponse?.rows)) return uploadResponse.rows;
  if (Array.isArray(uploadResponse?.records)) return uploadResponse.records;
  if (uploadResponse?.data && typeof uploadResponse.data === 'object') return uploadResponse.data;
  if (uploadResponse?.rows && typeof uploadResponse.rows === 'object') return uploadResponse.rows;
  return uploadResponse;
}

function hasUsableData(data) {
  if (data === null || data === undefined) return false;
  if (Array.isArray(data)) return data.length > 0;
  if (typeof data === 'object') return Object.keys(data).length > 0;
  return false;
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
  const [currentStep, setCurrentStep] = useState(1);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadedData, setUploadedData] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [insights, setInsights] = useState(null);
  const [recommendations, setRecommendations] = useState([]);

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
  const canGoToRecommendations = hasAnalyzed && recommendations.length > 0;

  const handleFileSelect = (file) => {
    setUploadError('');
    setSelectedFile(file);
    setUploadedData(null);
    setHasAnalyzed(false);
    setInsights(null);
    setRecommendations([]);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setUploadedData(null);
    setUploadError('');
    setHasAnalyzed(false);
    setInsights(null);
    setRecommendations([]);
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
      // Step 1: upload CSV
      const uploadResponse = await uploadCSV(selectedFile);
      console.log('Upload response (dashboard):', uploadResponse);

      const extractedData = extractUploadedData(uploadResponse);
      console.log('Extracted uploaded data:', extractedData);
      setUploadedData(extractedData);

      if (!hasUsableData(extractedData)) {
        throw new Error('Upload succeeded but no data was returned. Please check the CSV file.');
      }

      // Step 2: analyze
      const analysisResult = await analyzeData(extractedData);
      console.log('Analysis result:', analysisResult);

      const normalizedInsights = normalizeInsights(analysisResult);
      setInsights(normalizedInsights);

      // Step 3: recommendations
      const recommendationsResult = await getRecommendations(
        analysisResult?.insights ?? analysisResult ?? normalizedInsights,
      );
      console.log('Recommendations result:', recommendationsResult);

      const normalizedRecommendations = normalizeRecommendations(recommendationsResult);
      setRecommendations(normalizedRecommendations);

      setHasAnalyzed(true);
      setCurrentStep(2);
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

      let normalizedRecommendations = mockRecommendations;
      try {
        const recommendationsResult = await getRecommendations(
          sampleResult?.insights ?? sampleResult ?? normalizedInsights,
        );
        normalizedRecommendations = normalizeRecommendations(recommendationsResult);
      } catch (recError) {
        console.warn('Sample recommendations fallback to mock:', recError);
        normalizedRecommendations = mockRecommendations;
      }

      setInsights(normalizedInsights);
      setRecommendations(normalizedRecommendations);
      setHasAnalyzed(true);
      setCurrentStep(2);
      if (!selectedFile) {
        setSelectedFile({ name: 'sample-data.csv', size: 0 });
      }
    } catch (error) {
      console.error('Sample data error:', error);
      setUploadError(error.message || 'Failed to load sample insights.');
    } finally {
      setLoading(false);
    }
  };

  const handleStepChange = (stepId) => {
    if (isPreview) return;
    if (stepId === 1) setCurrentStep(1);
    if (stepId === 2 && canGoToInsights) setCurrentStep(2);
    if (stepId === 3 && canGoToRecommendations) setCurrentStep(3);
  };

  const handleStartOver = () => {
    setSelectedFile(null);
    setUploadedData(null);
    setUploadError('');
    setHasAnalyzed(false);
    setInsights(null);
    setRecommendations([]);
    setLoading(false);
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
          <RecommendationsSection
            recommendations={mockRecommendations}
            onStartOver={handleStartOver}
            onBack={handleBackToInsights}
          />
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
                  onClick={() => setCurrentStep(3)}
                >
                  Next: See AI Recommendations
                  <ArrowRight size={18} />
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
            onStartOver={handleStartOver}
            onBack={handleBackToInsights}
          />
        </div>
      )}
    </main>
  );
}
