import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Dashboard from './pages/Dashboard';

function App() {
  const [recommendationStatusesByScope, setRecommendationStatusesByScope] = useState({});
  const updateRecommendationStatus = (analysisScope, recommendationId, status) => {
    setRecommendationStatusesByScope((previous) => ({
      ...previous,
      [analysisScope]: {
        ...previous[analysisScope],
        [recommendationId]: status,
      },
    }));
  };
  const clearRecommendationStatuses = () => setRecommendationStatusesByScope({});
  const dashboardForStep = (routeStep) => (
    <Dashboard
      routeStep={routeStep}
      recommendationStatusesByScope={recommendationStatusesByScope}
      onRecommendationStatusChange={updateRecommendationStatus}
      onClearRecommendationStatuses={clearRecommendationStatuses}
    />
  );

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-background text-text">
        <header className="border-b border-border/80 bg-background/90 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-center justify-between gap-4 px-6 py-5 xl:flex-nowrap xl:px-6 xl:py-[30.5px] 2xl:px-0">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white shadow-sm xl:h-[50px] xl:w-[50px]">
                <Sparkles size={20} className="xl:hidden" />
                <Sparkles size={26} className="hidden xl:block" />
              </div>
              <div>
                <p className="text-lg font-bold leading-tight tracking-tight text-text xl:text-2xl">AMIA</p>
                <p className="text-xs leading-tight text-muted xl:text-lg">AI Marketing Intelligence Agent</p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold tracking-wide text-primary xl:gap-2 xl:px-4 xl:py-1.5 xl:text-sm">
              <Sparkles size={15} />
              Synthetic Data
            </span>
          </div>
        </header>

        <Routes>
          <Route path="/" element={dashboardForStep(1)} />
          <Route path="/upload" element={dashboardForStep(1)} />
          <Route path="/dashboard" element={dashboardForStep(1)} />
          <Route path="/insights" element={dashboardForStep(2)} />
          <Route path="/results" element={dashboardForStep(2)} />
          <Route path="/recommendations" element={dashboardForStep(3)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Sparkles
          size={48}
          strokeWidth={1}
          aria-hidden="true"
          className="pointer-events-none fixed bottom-8 right-8 hidden text-white/80 xl:block"
        />
      </div>
    </BrowserRouter>
  );
}

export default App;
