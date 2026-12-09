import CenterActivityCard from '../components/dashboard/CenterActivityCard';
import LearningPreviewCard from '../components/dashboard/LearningPreviewCard';
import MostBoughtSection from '../components/dashboard/MostBoughtSection';
import PerformanceAnalyticsCard from '../components/dashboard/PerformanceAnalyticsCard';
import PortfolioSummaryCard from '../components/dashboard/PortfolioSummaryCard';
import ProductsAndToolsCard from '../components/dashboard/ProductsAndToolsCard';
import QuickOrderPanel from '../components/dashboard/QuickOrderPanel';
import StockChartCard from '../components/dashboard/StockChartCard';
import TopMoversTableSection from '../components/dashboard/TopMoversTableSection';
import YourInvestmentsCard from '../components/dashboard/YourInvestmentsCard';

export default function Dashboard() {
  return (
    <div className="space-y-8">
      {/* Primary Groww-Inspired Two-Column Explore Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Section: Most Bought Stocks & Top Movers */}
        <div className="xl:col-span-8 space-y-7 min-w-0">
          <MostBoughtSection />
          <TopMoversTableSection />
        </div>

        {/* Right Section: Your Investments & Existing Products/Tools */}
        <div className="xl:col-span-4 space-y-6 min-w-0">
          <YourInvestmentsCard />
          <ProductsAndToolsCard />
        </div>
      </div>

      {/* Live Candlestick Chart + Quick Paper Order Desk + Activity */}
      <section aria-label="Interactive Trading Workspace" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
            Live Chart &amp; Quick Paper Order
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Select any stock above or trade directly below
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-12 xl:col-span-6">
            <StockChartCard />
          </div>
          <div className="lg:col-span-6 xl:col-span-3">
            <QuickOrderPanel />
          </div>
          <div className="lg:col-span-6 xl:col-span-3">
            <CenterActivityCard />
          </div>
        </div>
      </section>

      {/* Portfolio Breakdown, Performance Analytics & Learning */}
      <section aria-label="Portfolio Insights, Performance and Learning" className="space-y-4">
        <h2 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
          Portfolio Insights, Performance &amp; Learning
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-6 xl:col-span-4">
            <PortfolioSummaryCard />
          </div>
          <div className="lg:col-span-6 xl:col-span-4">
            <PerformanceAnalyticsCard />
          </div>
          <div className="lg:col-span-12 xl:col-span-4">
            <LearningPreviewCard />
          </div>
        </div>
      </section>
    </div>
  );
}
