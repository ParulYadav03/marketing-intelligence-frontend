function App() {
  return (
    <div className="min-h-screen bg-background text-text">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-10">
        <header className="space-y-2">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-muted">
            Design System Preview
          </p>
          <h1 className="text-[28px] font-bold leading-tight text-text">
            AI Marketing Intelligence Agent
          </h1>
          <p className="max-w-2xl text-base text-muted">
            This preview confirms the global theme, typography, and core UI styles are
            applied before feature development begins.
          </p>
        </header>

        <section className="grid gap-6 md:grid-cols-[280px_1fr]">
          <div className="card p-6">
            <p className="text-sm font-medium text-muted">Total Campaign Spend</p>
            <p className="mt-3 text-3xl font-bold text-text">$24,800</p>
            <p className="mt-2 text-sm font-medium text-success">+12.4% vs last month</p>
          </div>

          <div className="card flex flex-col justify-between gap-6 p-6">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-primary">Sample Content</p>
              <p className="text-base text-text">
                Use this workspace to turn marketing performance data into clear KPIs,
                visual insights, and actionable recommendations.
              </p>
              <p className="text-sm text-muted">
                Secondary text uses the muted token for supporting context.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn-primary">
                Primary Action
              </button>
              <button type="button" className="btn-secondary">
                Secondary Action
              </button>
            </div>
          </div>
        </section>

        <section className="card p-6">
          <label htmlFor="sample-input" className="mb-2 block text-sm font-medium text-text">
            Sample Input
          </label>
          <input
            id="sample-input"
            type="text"
            placeholder="Enter a campaign name"
            className="w-full max-w-md"
          />
        </section>
      </div>
    </div>
  );
}

export default App;
