import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';

const SIDEBAR_KEY = 'amia_sidebar_collapsed';
const ACTIVE_DATASET_REMOVED_KEY = 'activeDatasetRemoved:demo-user';
const SELECTED_MARKET_KEY = 'selectedMarket:demo-user';
const SUPPORTED_MARKETS = ['China', 'United Kingdom (London)', 'Chile', 'United States'];
const TOP_BAR_LOCK_KEYS = {
  2: 'insights',
  3: 'recommendations',
  4: 'market-comparison',
  5: 'history',
};

function getStoredSelectedMarket() {
  try {
    const market = localStorage.getItem(SELECTED_MARKET_KEY);
    return SUPPORTED_MARKETS.includes(market) ? market : null;
  } catch {
    return null;
  }
}

function getInitialCollapsed() {
  if (window.innerWidth < 768) return true;
  try { return localStorage.getItem(SIDEBAR_KEY) === '1'; } catch { return false; }
}

function getStoredHistoryCount() {
  try {
    const raw = localStorage.getItem('analysisHistory:demo-user');
    const history = raw ? JSON.parse(raw) : [];
    return Array.isArray(history) ? history.length : 0;
  } catch {
    return 0;
  }
}

function wasActiveDatasetRemoved() {
  try {
    return localStorage.getItem(ACTIVE_DATASET_REMOVED_KEY) === '1';
  } catch {
    return false;
  }
}

function getStoredDatasetAvailability() {
  try {
    if (wasActiveDatasetRemoved()) return false;
    if (localStorage.getItem('marketing_upload')) return true;
    const storedAnalysis =
      localStorage.getItem('lastAnalysis:demo-user') ||
      localStorage.getItem('lastAnalysis') ||
      localStorage.getItem('lastInsights');
    const parsed = storedAnalysis ? JSON.parse(storedAnalysis) : null;
    return Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
  } catch {
    return false;
  }
}

function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(getInitialCollapsed);
  const [selectedMarket, setSelectedMarketState] = useState(getStoredSelectedMarket);
  const setSelectedMarket = useCallback((market) => {
    const nextMarket = SUPPORTED_MARKETS.includes(market) ? market : null;
    setSelectedMarketState(nextMarket);
    try {
      if (nextMarket) localStorage.setItem(SELECTED_MARKET_KEY, nextMarket);
      else localStorage.removeItem(SELECTED_MARKET_KEY);
    } catch {}
  }, []);
  const [recommendationStatusesByScope, setRecommendationStatusesByScope] = useState({});
  const [recommendationsChatOpen, setRecommendationsChatOpen] = useState(false);
  const [sidebarAction, setSidebarAction] = useState(null);
  const [historyCount, setHistoryCount] = useState(getStoredHistoryCount);
  const [hasDataset, setHasDataset] = useState(getStoredDatasetAvailability);
  const [datasetNotice, setDatasetNotice] = useState('');

  useEffect(() => {
    try { localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0'); } catch {}
  }, [collapsed]);

  useEffect(() => {
    const collapseOnSmallViewport = () => {
      if (window.innerWidth < 768) setCollapsed(true);
    };
    window.addEventListener('resize', collapseOnSmallViewport);
    return () => window.removeEventListener('resize', collapseOnSmallViewport);
  }, []);

  const updateRecommendationStatus = (analysisScope, recommendationId, status) => {
    setRecommendationStatusesByScope((previous) => ({
      ...previous,
      [analysisScope]: {
        ...(previous[analysisScope] || {}),
        [recommendationId]: status,
      },
    }));
  };
  const loadRecommendationStatuses = useCallback((analysisScope, statuses) => {
    setRecommendationStatusesByScope((previous) => ({
      ...previous,
      [analysisScope]: {
        ...(previous[analysisScope] || {}),
        ...statuses,
      },
    }));
  }, []);
  const clearRecommendationStatuses = () => setRecommendationStatusesByScope({});

  const isHistoryPage = location.pathname === '/history';
  const isMarketComparisonPage = location.pathname === '/market-comparison';
  const activeStep = isHistoryPage ? 5 : isMarketComparisonPage ? 4 : location.pathname === '/recommendations' ? 3 : (location.pathname === '/results' || location.pathname === '/insights') ? 2 : 1;
  const activeId = isHistoryPage ? 'history' : isMarketComparisonPage ? 'market-comparison' : location.pathname === '/recommendations' ? 'recommendations' : (location.pathname === '/results' || location.pathname === '/insights') ? 'insights' : 'upload';

  const handleNavigate = (id) => {
    if (id === 'upload') navigate('/upload');
    else if (id === 'insights') navigate('/results');
    else if (id === 'recommendations') navigate('/recommendations');
    else if (id === 'market-comparison') navigate('/market-comparison');
    else if (id === 'history') navigate('/history');
  };

  const handleStepClick = (step) => {
    if (locks[TOP_BAR_LOCK_KEYS[step]]) return;
    if (step === 1) navigate('/upload');
    if (step === 2) navigate('/results');
    if (step === 3) navigate('/recommendations');
    if (step === 4) navigate('/market-comparison');
    if (step === 5) navigate('/history');
  };

  const handleDatasetAvailabilityChange = useCallback((available, notice = '') => {
    setHasDataset(available);
    setDatasetNotice(notice);
  }, []);

  const locks = {
    insights: hasDataset ? '' : 'Upload dataset first',
    recommendations: hasDataset ? '' : 'Upload dataset first',
    'market-comparison': (historyCount > 0 || hasDataset) ? '' : 'Save an analysis first',
    history: (historyCount > 0 || hasDataset) ? '' : 'Save an analysis first',
  };
  const topBarStepLocks = {
    2: locks.insights,
    3: locks.recommendations,
    4: locks['market-comparison'],
    5: locks.history,
  };

  const dashboardForStep = (routeStep) => (
    <Dashboard
      routeStep={routeStep}
      selectedMarket={selectedMarket}
      onMarketChange={setSelectedMarket}
      onHistoryCountChange={setHistoryCount}
      onDatasetAvailabilityChange={handleDatasetAvailabilityChange}
      datasetNotice={datasetNotice}
      sidebarAction={sidebarAction}
      onSidebarActionHandled={() => setSidebarAction(null)}
      recommendationStatusesByScope={recommendationStatusesByScope}
      onRecommendationStatusChange={updateRecommendationStatus}
      onRecommendationStatusesLoaded={loadRecommendationStatuses}
      onClearRecommendationStatuses={clearRecommendationStatuses}
      recommendationsChatOpen={recommendationsChatOpen}
      onRecommendationsChatOpenChange={setRecommendationsChatOpen}
    />
  );
  const protectedDatasetRoute = (routeStep) => (
    !hasDataset && wasActiveDatasetRemoved()
      ? <Navigate to="/upload" replace state={{ notice: datasetNotice || 'Dataset removed. Upload again to continue.' }} />
      : dashboardForStep(routeStep)
  );

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C1C1C]">
      <Sidebar
        collapsed={collapsed}
        onToggle={(next) => setCollapsed(typeof next === 'boolean' ? next : !collapsed)}
        activeId={activeId}
        onNavigate={handleNavigate}
        selectedMarket={selectedMarket}
        onMarketChange={setSelectedMarket}
        historyCount={historyCount}
        locks={locks}
      />

      <div className={`min-w-0 transition-all duration-300 ease-in-out ${collapsed ? 'ml-[72px]' : 'ml-[268px]'}`}>
        <TopBar
          activeStep={activeStep}
          onStepClick={handleStepClick}
          onReopenPrevious={() => navigate('/history')}
          stepLocks={topBarStepLocks}
        />

        <main className="min-w-0">
          <Routes>
            <Route path="/" element={dashboardForStep(1)} />
            <Route path="/upload" element={dashboardForStep(1)} />
            <Route path="/dashboard" element={dashboardForStep(1)} />
            <Route path="/insights" element={protectedDatasetRoute(2)} />
            <Route path="/results" element={protectedDatasetRoute(2)} />
            <Route path="/recommendations" element={protectedDatasetRoute(3)} />
            <Route path="/market-comparison" element={dashboardForStep(4)} />
            <Route path="/history" element={dashboardForStep(5)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  );
}
