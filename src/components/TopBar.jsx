import { BarChart3, Check, Clock3, Sparkles, Upload } from 'lucide-react';

const STEPS = [
  { id: 1, label: 'Upload', icon: Upload },
  { id: 2, label: 'Insights', icon: BarChart3 },
  { id: 3, label: 'Recommendations', icon: Sparkles },
];

export default function TopBar({
  activeStep = 1,
  onStepClick,
  onReopenPrevious,
  recommendationsChatOpen = false,
  historyView = false,
}) {
  const stepName = activeStep === 1
    ? 'Market & Dataset Setup'
    : activeStep === 2
      ? 'Performance & Ask AI'
      : 'Strategic Recommendations';
  const focusStep = !historyView && (activeStep === 2 || activeStep === 3);
  return (
    <header className="sticky top-0 z-20 border-b border-[#E8E5DF] bg-[#FAF9F6]/95 backdrop-blur-sm">
      <div className="flex min-h-[64px] items-center justify-between gap-4 px-5 py-2">
        <div className="min-w-0">
          <p className="text-[12px] text-[#8A8F96]">
            {historyView ? (
              <span className="font-semibold text-[#1C1C1C]">Dashboard</span>
            ) : (
              <>
                <span>Dashboard</span>
                <span className="mx-2 text-[#C9C7C2]">/</span>
                <span className="font-semibold text-[#1C1C1C]">{`Step ${activeStep}: ${stepName}`}</span>
              </>
            )}
          </p>
        </div>

        <div className="hidden md:flex items-center gap-2.5">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const active = !historyView && activeStep === step.id;
            const done = historyView || activeStep > step.id;
            return (
              <div key={step.id} className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onStepClick?.(step.id)}
                  className={`flex items-center gap-1.5 text-[12px] ${
                    focusStep
                      ? `rounded-full px-2.5 py-1.5 ${active ? 'bg-[#E4EEE8] font-medium text-[#1C1C1C]' : done ? 'text-[#1E3A2F]' : 'text-[#6B7280]'}`
                      : active
                        ? 'font-medium text-[#1C1C1C]'
                        : done
                          ? 'text-[#1E3A2F]'
                          : 'text-[#6B7280]'
                  }`}
                >
                  {(focusStep || historyView) && done ? (
                    <Check size={16} className="text-[#1E3A2F]" />
                  ) : (
                    <Icon size={16} className={active || done ? 'text-[#1E3A2F]' : 'text-[#8A8F96]'} />
                  )}
                  <span>
                    {step.id === 3 && recommendationsChatOpen
                      ? 'Ask AMIA (Chat Open)'
                      : `${step.id}. ${step.label}`}
                  </span>
                </button>
                {idx < STEPS.length - 1 && <div className={`h-px w-7 ${done ? 'bg-[#1E3A2F]/40' : 'bg-[#DAD7D1]'}`} />}
              </div>
            );
          })}
        </div>

        {!historyView && (
          <button
            type="button"
            onClick={onReopenPrevious}
            className="inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#DAD7D1] bg-white px-2.5 text-[11px] font-medium text-[#3A3A3A] shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:bg-[#FAF9F6]"
          >
            <Clock3 size={14} className="text-[#6B7280]" />
            <span className="hidden sm:inline">Reopen Previous Analysis</span>
            <span className="sm:hidden">History</span>
          </button>
        )}
      </div>
    </header>
  );
}
