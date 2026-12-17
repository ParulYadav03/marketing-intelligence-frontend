import { ArrowRight, Clock3 } from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Market & Dataset Setup', compactLabel: 'Market & Dataset' },
  { id: 2, label: 'Performance & Ask AI', compactLabel: 'Performance' },
  { id: 3, label: 'Strategic Recommendations', compactLabel: 'Recommendations' },
  { id: 4, label: 'Market Comparison', compactLabel: 'Comparison' },
  { id: 5, label: 'Analysis History', compactLabel: 'History' },
];

export default function TopBar({ activeStep = 1, onStepClick, onReopenPrevious, stepLocks = {} }) {
  const currentStep = STEPS.find((step) => step.id === activeStep) || STEPS[0];
  const nextStep = STEPS.find((step) => step.id > currentStep.id);
  const nextStepLockMessage = nextStep ? stepLocks[nextStep.id] : '';

  const renderStepLabel = (step) => (
    <>
      <span className="hidden sm:inline">{`Step ${step.id} - ${step.label}`}</span>
      <span className="sm:hidden">{`Step ${step.id} - ${step.compactLabel}`}</span>
    </>
  );

  return (
    <header className="sticky top-0 z-20 border-b border-[#E8E5DF] bg-[#FAF9F6]/95 backdrop-blur-sm">
      <div className="flex min-h-[56px] items-center gap-2.5 px-4 py-2 sm:gap-4 sm:px-5">
        <span className="shrink-0 text-[11px] font-medium text-[#686D67] sm:text-[12px]">
          Dashboard
        </span>
        <nav aria-label="Current and next steps" className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            aria-label={`Step ${currentStep.id} - ${currentStep.label}`}
            aria-current="step"
            onClick={() => onStepClick?.(currentStep.id)}
            className="min-w-0 truncate rounded-lg bg-[#E4EEE8] px-2 py-1.5 text-[10px] font-semibold text-[#1C1C1C] sm:px-3 sm:text-[12px]"
          >
            {renderStepLabel(currentStep)}
          </button>
          {nextStep && (
            <>
              <ArrowRight size={13} aria-hidden="true" className="shrink-0 text-[#9A9D96]" />
              <button
                type="button"
                aria-label={`Step ${nextStep.id} - ${nextStep.label}`}
                aria-disabled={nextStepLockMessage ? true : undefined}
                disabled={Boolean(nextStepLockMessage)}
                title={nextStepLockMessage || undefined}
                onClick={() => onStepClick?.(nextStep.id)}
                className="min-w-0 truncate rounded-lg px-1.5 py-1.5 text-[10px] font-medium text-[#777B75] transition-colors hover:bg-white hover:text-[#30342F] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-transparent disabled:hover:text-[#777B75] sm:px-2 sm:text-[12px]"
              >
                {renderStepLabel(nextStep)}
              </button>
            </>
          )}
        </nav>
        <button
          type="button"
          aria-label="Reopen Previous Analysis"
          onClick={onReopenPrevious}
          className="ml-auto inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#DAD7D1] bg-white px-2.5 text-[11px] font-medium text-[#3A3A3A] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-[#FAF9F6]"
        >
          <Clock3 size={14} className="text-[#6B7280]" />
          <span className="hidden sm:inline">Reopen Previous Analysis</span>
          <span className="sm:hidden">History</span>
        </button>
      </div>
    </header>
  );
}
