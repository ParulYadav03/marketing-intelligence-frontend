import { ArrowRight, BarChart3, Check, Sparkles, Upload } from 'lucide-react';

const steps = [
  { id: 1, label: 'Upload', icon: Upload },
  { id: 2, label: 'Insights', icon: BarChart3 },
  { id: 3, label: 'Recommendations', icon: Sparkles },
];

export default function StepIndicator({ currentStep, onStepChange, completedSteps = [] }) {
  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="grid grid-cols-3 items-center gap-1 lg:flex lg:gap-0">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isActive = currentStep === step.id;
          const isCompleted = completedSteps.includes(step.id);
          const isEnabled = isCompleted || isActive || step.id < currentStep;
          const isLast = index === steps.length - 1;

          return (
            <li
              key={step.id}
              className="relative flex min-w-0 flex-col items-center lg:flex-1 lg:flex-row"
            >
              <button
                type="button"
                onClick={() => isEnabled && onStepChange?.(step.id)}
                disabled={!isEnabled}
                className="group relative z-10 flex min-w-0 flex-col items-center gap-1 text-center disabled:cursor-not-allowed lg:shrink-0 lg:flex-row lg:gap-2 xl:gap-2.5"
                aria-current={isActive ? 'step' : undefined}
              >
                <span
                  className={[
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all duration-200 lg:h-10 lg:w-10 xl:h-11 xl:w-11',
                    isActive
                      ? 'border-primary bg-primary text-white shadow-sm ring-4 ring-primary/10'
                      : isCompleted
                        ? 'border-success bg-success text-white'
                        : 'border-border bg-white text-muted',
                  ].join(' ')}
                >
                  {isCompleted ? (
                    <Check size={20} strokeWidth={2.2} />
                  ) : (
                    <Icon size={18} className="xl:hidden" />
                  )}
                  {!isCompleted && <Icon size={20} className="hidden xl:block" />}
                </span>
                <span className="flex min-w-0 flex-col items-center gap-0.5 lg:flex-row lg:gap-1.5 xl:gap-2">
                  <span
                    className={[
                      'whitespace-nowrap text-[11px] font-semibold sm:text-xs lg:text-base xl:text-lg',
                      isActive || isCompleted ? 'text-text' : 'text-muted',
                    ].join(' ')}
                  >
                    {step.label}
                  </span>
                  <span
                    className={[
                      'rounded-full px-1.5 py-0.5 text-[9px] leading-4 sm:text-[10px] lg:px-2 lg:text-xs xl:px-2.5 xl:py-1 xl:text-sm',
                      isActive
                        ? 'bg-primary/10 text-primary'
                        : isCompleted
                          ? 'bg-success/10 text-success'
                          : 'bg-background text-muted',
                    ].join(' ')}
                  >
                    {isActive ? 'Current step' : isCompleted ? 'Completed' : 'Upcoming'}
                  </span>
                </span>
              </button>
              {!isLast && (
                <span
                  className="absolute left-1/2 right-[-50%] top-5 hidden items-center lg:static lg:ml-3 lg:flex lg:min-w-5 lg:flex-1 xl:ml-4"
                  aria-hidden="true"
                >
                  <span className="h-px flex-1 bg-border" />
                  <ArrowRight size={16} strokeWidth={1.5} className="shrink-0 text-border" />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
