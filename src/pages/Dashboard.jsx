import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import ChartsSection from '../components/ChartsSection';
import KpiCards from '../components/KpiCards';
import StepIndicator from '../components/StepIndicator';
import UploadSection from '../components/UploadSection';
import { mockInsights } from '../utils/mockData';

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

export default function Dashboard() {
  const [currentStep, setCurrentStep] = useState(1);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [hasAnalyzed, setHasAnalyzed] = useState(false);

  const completedSteps = useMemo(() => {
    const done = [];
    if (selectedFile) done.push(1);
    if (hasAnalyzed) done.push(2);
    return done;
  }, [selectedFile, hasAnalyzed]);

  const canGoToInsights = Boolean(selectedFile);
  const canGoToRecommendations = hasAnalyzed;

  const handleFileSelect = (file) => {
    setUploadError('');
    setSelectedFile(file);
    setHasAnalyzed(false);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setUploadError('');
    setHasAnalyzed(false);
    setCurrentStep(1);
  };

  const handleAnalyze = () => {
    if (!selectedFile) {
      setUploadError('Please select a CSV file before continuing.');
      return;
    }
    setUploadError('');
    setHasAnalyzed(true);
    setCurrentStep(2);
  };

  const handleStepChange = (stepId) => {
    if (stepId === 1) setCurrentStep(1);
    if (stepId === 2 && canGoToInsights) {
      setHasAnalyzed(true);
      setCurrentStep(2);
    }
    if (stepId === 3 && canGoToRecommendations) setCurrentStep(3);
  };

  const step = STEP_COPY[currentStep];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-8">
      <div className="card fade-in p-5 sm:p-6">
        <StepIndicator
          currentStep={currentStep}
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

      {currentStep === 1 && (
        <div className="fade-in">
          <UploadSection
            selectedFile={selectedFile}
            error={uploadError}
            onFileSelect={handleFileSelect}
            onClear={handleClearFile}
            onAnalyze={handleAnalyze}
            onError={setUploadError}
          />

          <div className="mx-auto mt-6 flex w-full max-w-[600px] items-center justify-between gap-4 border-t border-border pt-5">
            <p className="text-sm text-muted">
              {selectedFile
                ? 'File is ready. You can continue to insights.'
                : 'Upload a file to unlock the next step.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (!selectedFile) return;
                setHasAnalyzed(true);
                setCurrentStep(2);
              }}
              disabled={!selectedFile}
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors disabled:cursor-not-allowed disabled:text-muted"
            >
              Next: See your performance insights
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {currentStep === 2 && (
        <div className="fade-in space-y-6">
          {!selectedFile ? (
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
                  <span className="font-semibold text-text">{selectedFile.name}</span>
                </div>
                <button type="button" className="btn-secondary" onClick={() => setCurrentStep(1)}>
                  <ArrowLeft size={18} />
                  Back to Upload
                </button>
              </div>

              <KpiCards kpis={mockInsights.kpis} />
              <ChartsSection
                channelData={mockInsights.channelData}
                weeklyTrend={mockInsights.weeklyTrend}
                bestChannel={mockInsights.bestChannel}
                worstChannel={mockInsights.worstChannel}
              />

              <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-muted">
                  Ready for the next step? Get simple actions based on these results.
                </p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setHasAnalyzed(true);
                    setCurrentStep(3);
                  }}
                >
                  Next: See AI Recommendations
                  <ArrowRight size={18} />
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {currentStep === 3 && (
        <div className="card fade-in mx-auto flex w-full max-w-2xl flex-col items-center gap-4 p-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15 text-primary">
            <Sparkles size={28} />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-text">Recommendations are coming next</h2>
            <p className="text-sm text-muted">
              This step will turn your insights into clear, practical actions.
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={() => setCurrentStep(2)}>
            <ArrowLeft size={18} />
            Back to Insights
          </button>
        </div>
      )}
    </main>
  );
}
