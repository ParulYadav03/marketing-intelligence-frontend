import { ArrowRight, BarChart3, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import StepIndicator from '../components/StepIndicator';
import UploadSection from '../components/UploadSection';

const STEP_COPY = {
  1: {
    kicker: 'Step 1 of 3 - Let’s start by uploading your file',
    title: 'Upload your data',
    description:
      'Start with a CSV export so we can prepare performance insights for your marketing campaigns.',
  },
  2: {
    kicker: 'Step 2 of 3 - Review your performance insights',
    title: 'Insights',
    description:
      'This is where your campaign performance summary will appear once insights are connected.',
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

  const completedSteps = useMemo(() => {
    const done = [];
    if (selectedFile) done.push(1);
    if (currentStep > 2) done.push(2);
    return done;
  }, [selectedFile, currentStep]);

  const canGoNext = currentStep === 1 ? Boolean(selectedFile) : false;

  const handleFileSelect = (file) => {
    setUploadError('');
    setSelectedFile(file);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setUploadError('');
  };

  const handleAnalyze = () => {
    if (!selectedFile) {
      setUploadError('Please select a CSV file before continuing.');
      return;
    }
    setUploadError('');
    setCurrentStep(2);
  };

  const handleNext = () => {
    if (currentStep === 1 && selectedFile) {
      setCurrentStep(2);
    }
  };

  const step = STEP_COPY[currentStep];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-8">
      <div className="card fade-in p-5 sm:p-6">
        <StepIndicator
          currentStep={currentStep}
          completedSteps={completedSteps}
          onStepChange={(stepId) => {
            if (stepId === 1) setCurrentStep(1);
            if (stepId === 2 && selectedFile) setCurrentStep(2);
          }}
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
        </div>
      )}

      {currentStep === 2 && (
        <div className="card fade-in mx-auto flex w-full max-w-2xl flex-col items-center gap-4 p-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <BarChart3 size={28} />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-text">Insights are coming next</h2>
            <p className="text-sm text-muted">
              Your file <span className="font-medium text-text">{selectedFile?.name}</span> is ready.
              Charts and KPI insights will be added in the next step of the build.
            </p>
          </div>
          <button type="button" className="btn-secondary" onClick={() => setCurrentStep(1)}>
            Back to upload
          </button>
        </div>
      )}

      {currentStep === 3 && (
        <div className="card fade-in mx-auto flex w-full max-w-2xl flex-col items-center gap-4 p-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15 text-primary">
            <Sparkles size={28} />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-semibold text-text">Recommendations will appear here</h2>
            <p className="text-sm text-muted">
              This step will suggest what to do next after insights are available.
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
        <p className="text-sm text-muted">
          {currentStep === 1
            ? selectedFile
              ? 'File is ready. You can continue to insights.'
              : 'Upload a file to unlock the next step.'
            : 'You can move back to review the previous step.'}
        </p>

        {currentStep === 1 ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={!canGoNext}
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary transition-colors disabled:cursor-not-allowed disabled:text-muted"
          >
            Next: See your performance insights
            <ArrowRight size={16} />
          </button>
        ) : (
          <div />
        )}
      </div>
    </main>
  );
}
