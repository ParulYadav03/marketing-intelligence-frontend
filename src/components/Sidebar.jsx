import { ArrowLeftRight, BarChart3, ChevronLeft, ChevronRight, FolderClosed, Sparkles, Upload } from 'lucide-react';
import { brand } from '../config/brand';

const MENU = [
  { id: 'upload', step: '1. Market & Dataset', icon: Upload },
  { id: 'insights', step: '2. Performance & Ask AI', icon: BarChart3 },
  { id: 'recommendations', step: '3. Strategic Recommendations', icon: Sparkles },
  { id: 'market-comparison', step: '4. Market Comparison', icon: ArrowLeftRight },
  { id: 'history', step: '5. Analysis History', icon: FolderClosed },
];

const MARKET_INFO = {
  'China': { flag: '🇨🇳', desc: 'Ultra-luxury fragrance gifting, Xiaohongshu, Tier-1 cities focus' },
  'United Kingdom (London)': { flag: '🇬🇧', desc: 'Exclusive boutique, Harrods, high-net-worth VIP clienteling' },
  'Chile': { flag: '🇨🇱', desc: 'Emerging luxury niche, private tastings, Santiago exclusive retail' },
  'United States': { flag: '🇺🇸', desc: 'Multi-city flagship, luxury ecommerce, independent boutique partners' },
};

function MarketFlag({ market, className = '' }) {
  const flagClass = `h-4 w-6 shrink-0 overflow-hidden rounded-[2px] shadow-[0_0_0_1px_rgba(0,0,0,0.12)] ${className}`;
  if (market === 'China') {
    return (
      <svg role="img" aria-label="China flag" viewBox="0 0 24 16" className={flagClass}>
        <rect width="24" height="16" fill="#DE2910" />
        <path d="m5 2 .55 1.7h1.8L5.9 4.75l.55 1.7L5 5.4l-1.45 1.05.55-1.7-1.45-1.05h1.8L5 2Zm5 1 .2.6.65.02-.52.38.19.61-.52-.37-.53.37.2-.61-.52-.38.65-.02.2-.6Zm1.7 2 .2.6.65.02-.52.38.19.61-.52-.37-.53.37.2-.61-.52-.38.65-.02.2-.6Zm0 3 .2.6.65.02-.52.38.19.61-.52-.37-.53.37.2-.61-.52-.38.65-.02.2-.6Zm-1.7 2 .2.6.65.02-.52.38.19.61-.52-.37-.53.37.2-.61-.52-.38.65-.02.2-.6Z" fill="#FFDE00" />
      </svg>
    );
  }
  if (market === 'United Kingdom (London)') {
    return (
      <svg role="img" aria-label="United Kingdom flag" viewBox="0 0 24 16" className={flagClass}>
        <rect width="24" height="16" fill="#012169" />
        <path d="m0 0 24 16M24 0 0 16" stroke="#fff" strokeWidth="4" />
        <path d="m0 0 24 16M24 0 0 16" stroke="#C8102E" strokeWidth="1.5" />
        <path d="M12 0v16M0 8h24" stroke="#fff" strokeWidth="6" />
        <path d="M12 0v16M0 8h24" stroke="#C8102E" strokeWidth="2.5" />
      </svg>
    );
  }
  if (market === 'Chile') {
    return (
      <svg role="img" aria-label="Chile flag" viewBox="0 0 24 16" className={flagClass}>
        <rect width="24" height="8" fill="#fff" />
        <rect y="8" width="24" height="8" fill="#D52B1E" />
        <rect width="9" height="8" fill="#0039A6" />
        <path d="m4.5 1.2.78 2.4h2.52L5.76 5.08l.78 2.4L4.5 6l-2.04 1.48.78-2.4L1.2 3.6h2.52L4.5 1.2Z" fill="#fff" />
      </svg>
    );
  }
  if (market === 'United States') {
    return (
      <svg role="img" aria-label="United States flag" viewBox="0 0 24 16" className={flagClass}>
        <rect width="24" height="16" fill="#fff" />
        <path d="M0 0h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0zm0 2.46h24v1.23H0z" fill="#B22234" />
        <rect width="10.2" height="8.6" fill="#3C3B6E" />
        <path d="M2 1.3h.7v.7H2zm2 0h.7v.7H4zm2 0h.7v.7H6zm2 0h.7v.7H8zM3 2.8h.7v.7H3zm2 0h.7v.7H5zm2 0h.7v.7H7zm2 0h.7v.7H9zM2 4.3h.7V5H2zm2 0h.7V5H4zm2 0h.7V5H6zm2 0h.7V5H8zM3 5.8h.7v.7H3zm2 0h.7v.7H5zm2 0h.7v.7H7zm2 0h.7v.7H9z" fill="#fff" />
      </svg>
    );
  }
  return <span aria-hidden="true" className="text-sm">🌐</span>;
}

export default function Sidebar({
  collapsed,
  onToggle,
  activeId,
  onNavigate,
  selectedMarket,
  onMarketChange,
  historyCount = 0,
  locks = {},
}) {
  const market = selectedMarket ? MARKET_INFO[selectedMarket] : null;

  const handleItemClick = (id) => {
    if (collapsed) {
      onToggle(false); // auto-open when collapsed
    }
    onNavigate(id);
  };

  return (
    <aside
      className={`group/sidebar fixed left-0 top-0 z-40 flex h-screen flex-col border-r border-[#E8E5DF] bg-white transition-all duration-300 ease-in-out ${
        collapsed ? 'w-[72px]' : 'w-[268px]'
      }`}
    >
      {/* Toggle */}
      <button
        type="button"
        onClick={() => onToggle(!collapsed)}
        className="absolute -right-3 top-7 z-50 flex h-6 w-6 items-center justify-center rounded-full border border-[#D9D6D0] bg-white text-[#6B7280] shadow-sm hover:bg-[#FAF9F6] xl:opacity-0 xl:transition-opacity xl:group-hover/sidebar:opacity-100"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      {/* Brand */}
      <div className={`border-b border-[#ECEAE5] px-5 py-4 ${collapsed ? 'px-2 py-5' : ''}`}>
        <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3'}`}>
          <div className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-xl bg-[#1E3A2F] text-[#C9A227] shadow-sm">
            <Sparkles size={18} />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-[20px] font-bold leading-none tracking-tight text-[#1C1C1C]">{brand.shortName || 'AMIA'}</p>
              <p className="mt-1 text-[13px] leading-tight text-[#2B2B2B]">{brand.brandName}</p>
              <p className="mt-1 text-[9px] font-semibold tracking-[0.14em] text-[#B9975B]">AI MARKETING INTELLIGENCE</p>
            </div>
          )}
        </div>
      </div>

      {/* Menu */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="space-y-1">
          {MENU.map((item) => {
            const Icon = item.icon;
            const active = activeId === item.id;
            const lockMessage = locks[item.id];
            const locked = Boolean(lockMessage);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { if (locked) return; handleItemClick(item.id); }}
                aria-label={item.step}
                aria-current={active ? 'page' : undefined}
                aria-disabled={locked || undefined}
                disabled={locked}
                title={lockMessage || (collapsed ? item.step : undefined)}
                className={`group relative flex w-full items-center rounded-xl px-3 py-3 text-left transition-colors duration-200 ${
                  active ? 'bg-[#1E3A2F] text-white' : locked ? 'cursor-not-allowed text-[#A3A8AE] opacity-60' : 'text-[#6B7280] hover:bg-[#F6F5F1] hover:text-[#1C1C1C]'
                } ${collapsed ? 'justify-center px-0' : 'gap-3'}`}
              >
                <Icon size={18} className={active ? 'text-white' : 'text-[#7B7F86] group-hover:text-[#1E3A2F]'} />
                {!collapsed && <span className="whitespace-nowrap text-[12px] font-medium">{item.step}</span>}
                {!collapsed && item.id === 'history' && (
                  <span className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${active ? 'bg-white/15 text-white' : 'bg-[#F0EEEA] text-[#6B7280]'}`}>
                    {historyCount} Saved
                  </span>
                )}
                {!collapsed && active && item.id !== 'history' && (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#C9A227]" />
                )}

                {/* Tooltip when collapsed */}
                {collapsed && (
                  <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block">
                    {lockMessage || item.step}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Bottom market box */}
      <div className={`border-t border-[#ECEAE5] px-5 py-4 ${collapsed ? 'px-2' : ''}`}>
        {!collapsed ? (
          <div className="rounded-xl border border-[#E8E5DF] bg-[#FBFAF7] p-3">
            <p className="text-[10px] font-semibold tracking-[0.12em] text-[#8A8F96]">TARGET MARKET</p>
            <div className="relative mt-2">
              <select
                aria-label="Target Market"
                value={selectedMarket || ''}
                onChange={(e) => onMarketChange(e.target.value)}
                className="w-full appearance-none rounded-lg border border-[#E3E1DB] bg-white py-2 pl-9 pr-8 text-sm text-[#1C1C1C] outline-none focus:border-[#1E3A2F]"
              >
                <option value="" disabled>No market selected</option>
                {Object.keys(MARKET_INFO).map((m) => (
                  <option key={m} value={m}>{m === 'United Kingdom (London)' ? 'UK (London)' : m}</option>
                ))}
              </select>
              {selectedMarket && (
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
                  <MarketFlag market={selectedMarket} />
                </span>
              )}
              <ChevronRight size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[#777C73]" />
            </div>
            <p className="mt-3 text-sm text-[#2B2B2B]">
              <span className="text-[#6B7280]">Selected: </span>
              <span className="font-medium text-[#1C1C1C]">{selectedMarket || 'No market selected'}</span>
            </p>
            <p className="mt-1 text-[11px] leading-5 text-[#7B7F86]">
              {market?.desc || 'Choose a target market in Step 1 to begin.'}
            </p>
          </div>
        ) : (
          <div className="group relative flex justify-center">
            <button
              type="button"
              onClick={() => handleItemClick('upload')}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E5DF] bg-[#FBFAF7] text-lg"
              title="Target Market"
            >
              <MarketFlag market={selectedMarket} />
            </button>
            <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block">
              {selectedMarket ? `Target Market: ${selectedMarket}` : 'No market selected'}
            </span>
          </div>
        )}

        {/* Footer */}
        <div className={`mt-4 flex items-center ${collapsed ? 'flex-col gap-2' : 'justify-between gap-3'}`}>
          <span className={`inline-flex items-center rounded-full bg-[#F3EEE3] px-3 py-1 text-[10px] font-medium text-[#7A6A4A] ${collapsed ? 'px-2' : ''}`}>
            {collapsed ? 'SD' : 'Synthetic Data Mode'}
          </span>
          {!collapsed && <span className="text-[11px] text-[#9AA0A6]">Version 2.0</span>}
        </div>
      </div>
    </aside>
  );
}

export { MARKET_INFO, MarketFlag };
