import { Sparkles } from 'lucide-react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import Dashboard from './pages/Dashboard';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-background text-text">
        <header className="border-b border-border/80 bg-background/90 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
                <Sparkles size={20} />
              </div>
              <div>
                <p className="text-lg font-bold tracking-tight text-text">Allelique Insights</p>
                <p className="text-sm text-muted">AI Marketing Intelligence Agent</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <nav aria-label="Preview navigation" className="hidden items-center gap-2 text-[12px] text-muted sm:flex">
                <span className="text-muted/70">Preview:</span>
                <Link to="/upload" className="transition-colors hover:text-text">
                  Upload
                </Link>
                <span className="text-border">|</span>
                <Link to="/insights" className="transition-colors hover:text-text">
                  Insights
                </Link>
                <span className="text-border">|</span>
                <Link to="/recommendations" className="transition-colors hover:text-text">
                  Recommendations
                </Link>
              </nav>

              <span className="inline-flex items-center rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold tracking-wide text-primary">
                Synthetic Data
              </span>
            </div>
          </div>
        </header>

        <Routes>
          <Route path="/" element={<Dashboard routeStep={1} />} />
          <Route path="/upload" element={<Dashboard routeStep={1} />} />
          <Route path="/dashboard" element={<Dashboard routeStep={1} />} />
          <Route path="/insights" element={<Dashboard routeStep={2} />} />
          <Route path="/results" element={<Dashboard routeStep={2} />} />
          <Route path="/recommendations" element={<Dashboard routeStep={3} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
