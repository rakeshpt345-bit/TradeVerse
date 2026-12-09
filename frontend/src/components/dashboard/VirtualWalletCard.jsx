import { Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePortfolioMetrics } from '../../hooks/usePortfolioMetrics';
import { formatINR } from '../../utils/formatters';
import Card from '../ui/Card';

export default function VirtualWalletCard() {
  const { availableCash, reservedCash } = usePortfolioMetrics();
  const navigate = useNavigate();

  return (
    <Card
      hover
      className="p-4 sm:p-5 flex items-center justify-between gap-3 relative overflow-hidden cursor-pointer border-emerald-500/20"
    >
      <div
        onClick={() => navigate('/portfolio')}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter') navigate('/portfolio');
        }}
        className="flex items-center justify-between w-full gap-3"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
            <Wallet className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Your Virtual Balance
            </p>
            <p className="mt-0.5 text-xl sm:text-2xl font-display font-extrabold font-mono-num text-slate-900 dark:text-white truncate">
              {formatINR(availableCash, { decimals: availableCash % 1 === 0 ? 0 : 2 })}
            </p>
            {reservedCash > 0 ? (
              <p className="text-[10px] font-mono-num font-medium text-amber-500 mt-0.5">
                Reserved in Pending Orders: {formatINR(reservedCash)}
              </p>
            ) : (
              <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 mt-0.5">
                Virtual Trading • No Real Money
              </p>
            )}
          </div>
        </div>

        <div className="hidden sm:flex items-end gap-1.5 h-11 shrink-0 pr-1" aria-hidden="true">
          <span className="w-2 h-3 rounded-t bg-emerald-500/35" />
          <span className="w-2 h-5 rounded-t bg-emerald-500/55" />
          <span className="w-2 h-7 rounded-t bg-emerald-500/75" />
          <span className="w-2 h-9 rounded-t bg-emerald-500/90" />
          <span className="w-2 h-11 rounded-t bg-emerald-400" />
        </div>
      </div>
    </Card>
  );
}
