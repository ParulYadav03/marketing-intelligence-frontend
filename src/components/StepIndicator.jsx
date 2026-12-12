import { BarChart3, Check, Sparkles, Upload } from 'lucide-react';

const steps = [
  { id: 1, label: 'Upload', icon: Upload },
  { id: 2, label: 'Insights', icon: BarChart3 },
  { id: 3, label: 'Recommendations', icon: Sparkles },
];

export default function StepIndicator({ currentStep, onStepChange, completedSteps = [] }) {
  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="flex items-start justify-between gap-2">
        {steps.map((step, index) => {
          const Icon = step.icon;
          const isActive = currentStep === step.id;
          const isCompleted = completedSteps.includes(step.id);
          const isEnabled = isCompleted || isActive || step.id < currentStep;
          const isUpcoming = !isActive && !isCompleted;
          const isLast = index === steps.length - 1;

          return (
            <li key={step.id} className="flex min-w-0 flex-1 items-start">
              <button
                type="button"
                onClick={() => isEnabled && onStepChange?.(step.id)}
                disabled={!isEnabled}
                className="group flex min-w-0 flex-col items-center gap-3 text-center disabled:cursor-not-allowed"
                aria-current={isActive ? 'step' : undefined}
              >
                <span
                  className={[
                    'flex h-11 w-11 items-center justify-center rounded-full border transition-all duration-200',
                    isActive
                      ? 'border-primary bg-primary text-white shadow-sm'
                      : isCompleted
                        ? 'border-success bg-success text-white'
                        : 'border-border bg-white text-muted',
                  ].join(' ')}
                >
                  {isCompleted ? <Check size={20} strokeWidth={2.2} /> : <Icon size={20} />}
                </span>
                <span className="space-y-0.5">
                  <span
                    className={[
                      'block text-sm font-semibold',
                      isActive ? 'text-primary' : isCompleted ? 'text-success' : 'text-muted',
                    ].join(' ')}
                  >
                    {step.label}
                  </span>
                  <span className="block text-xs text-muted">
                    {isActive ? 'Current step' : isCompleted ? 'Completed' : 'Upcoming'}
                  </span>
                </span>
              </button>

              {!isLast && (
                <div className="mx-2 mt-5 hidden h-px flex-1 sm:block" aria-hidden="true">
                  <div
                    className={[
                      'h-full w-full rounded-full transition-colors duration-200',
                      currentStep > step.id || isCompleted ? 'bg-success/50' : 'bg-border',
                    ].join(' ')}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
