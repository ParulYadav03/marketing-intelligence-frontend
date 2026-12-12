import ChartsSection from '../components/ChartsSection';
import ErrorBanner from '../components/ErrorBanner';
import KpiCards from '../components/KpiCards';
import LoadingSpinner from '../components/LoadingSpinner';
import RecommendationsTable from '../components/RecommendationsTable';
import UploadSection from '../components/UploadSection';

export default function Dashboard() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-blue-600">
          Dashboard
        </p>
        <h1 className="text-3xl font-bold text-gray-900">
          AI Marketing Intelligence Agent
        </h1>
        <p className="text-gray-600">
          Upload marketing data to view insights, KPIs, and recommendations.
        </p>
      </header>

      <UploadSection />

      <div className="hidden">
        <LoadingSpinner />
        <ErrorBanner message="Example error placeholder." />
      </div>

      <KpiCards />
      <ChartsSection />
      <RecommendationsTable />
    </main>
  );
}
