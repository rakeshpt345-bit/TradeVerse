import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Outlet } from 'react-router-dom';
import VirtualDisclaimerBanner from '../components/common/VirtualDisclaimerBanner';
import MarketTickerBar from '../components/layout/MarketTickerBar';
import SubNavTabs from '../components/layout/SubNavTabs';
import TopHeader from '../components/layout/TopHeader';
import { useMarketSocket } from '../hooks/useMarketSocket';
import { hydrateAccountFromBackend } from '../redux/features/accountHydration';
import { fetchMarketData } from '../redux/features/marketSlice';
import { isMockMode } from '../services/apiClient';

export default function MainLayout() {
  const dispatch = useDispatch();
  const isAuthenticated = useSelector((state) => state.auth.isAuthenticated);

  // Hydrate market data and authoritative backend account state when connected to backend
  useEffect(() => {
    if (!isMockMode() && isAuthenticated) {
      dispatch(fetchMarketData());
      dispatch(hydrateAccountFromBackend());
    }
  }, [dispatch, isAuthenticated]);

  // Connect Socket.IO / simulated market feed once at layout level
  useMarketSocket();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--tv-bg)] text-[var(--tv-text)] overflow-x-hidden">
      <TopHeader />
      <SubNavTabs />
      <MarketTickerBar />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
        <Outlet />
      </main>

      <footer className="px-4 sm:px-6 lg:px-8 pb-6 max-w-[1440px] w-full mx-auto">
        <VirtualDisclaimerBanner />
      </footer>
    </div>
  );
}
