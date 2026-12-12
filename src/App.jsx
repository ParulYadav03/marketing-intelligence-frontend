import { Sparkles } from 'lucide-react';
import Dashboard from './pages/Dashboard';

function App() {
  return (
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

          <span className="inline-flex items-center rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold tracking-wide text-primary">
            Synthetic Data
          </span>
        </div>
      </header>

      <Dashboard />
    </div>
  );
}

export default App;
