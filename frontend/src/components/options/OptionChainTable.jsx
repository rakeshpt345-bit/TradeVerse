import { formatVolume } from '../../utils/formatters';

export default function OptionChainTable({
  chain,
  loading = false,
  selectedContractSymbol = null,
  showExtendedGreeks = false,
  onSelectContract,
}) {
  if (loading && !chain) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        Calculating Black-Scholes options chain...
      </div>
    );
  }

  const rows = chain?.rows || [];
  if (rows.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
        No option contracts available for the selected underlying and expiry.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[11px] font-mono-num border-collapse">
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <th
              colSpan={showExtendedGreeks ? 7 : 4}
              className="py-2 px-2 text-center text-[#00B386] font-bold tracking-wide"
            >
              CALLS (CE)
            </th>
            <th className="py-2 px-3 text-center bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold">
              STRIKE
            </th>
            <th
              colSpan={showExtendedGreeks ? 7 : 4}
              className="py-2 px-2 text-center text-rose-600 dark:text-rose-400 font-bold tracking-wide"
            >
              PUTS (PE)
            </th>
          </tr>
          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 bg-slate-50/60 dark:bg-slate-900/30">
            {showExtendedGreeks && (
              <>
                <th className="py-2 px-2 text-right">Delta</th>
                <th className="py-2 px-2 text-right hidden md:table-cell">Theta</th>
                <th className="py-2 px-2 text-right hidden lg:table-cell">Vega</th>
                <th className="py-2 px-2 text-right hidden xl:table-cell">OI</th>
              </>
            )}
            <th className="py-2 px-2 text-right">Call IV</th>
            <th className="py-2 px-2 text-right">Call Bid</th>
            <th className="py-2 px-2 text-right">Call Ask</th>
            <th className="py-2 px-2 text-right">Call LTP</th>

            <th className="py-2 px-3 text-center bg-slate-100 dark:bg-slate-800">₹</th>

            <th className="py-2 px-2 text-left">Put LTP</th>
            <th className="py-2 px-2 text-left">Put Bid</th>
            <th className="py-2 px-2 text-left">Put Ask</th>
            <th className="py-2 px-2 text-left">Put IV</th>
            {showExtendedGreeks && (
              <>
                <th className="py-2 px-2 text-left hidden xl:table-cell">OI</th>
                <th className="py-2 px-2 text-left hidden lg:table-cell">Vega</th>
                <th className="py-2 px-2 text-left hidden md:table-cell">Theta</th>
                <th className="py-2 px-2 text-left">Delta</th>
              </>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {rows.map((row) => {
            const ceSelected = selectedContractSymbol === row.ce.contractSymbol;
            const peSelected = selectedContractSymbol === row.pe.contractSymbol;
            const ceItmBg = row.isATM
              ? 'bg-emerald-50/80 dark:bg-emerald-500/12'
              : row.ce.isITM
              ? 'bg-emerald-50/35 dark:bg-emerald-500/[0.04]'
              : '';
            const peItmBg = row.isATM
              ? 'bg-emerald-50/80 dark:bg-emerald-500/12'
              : row.pe.isITM
              ? 'bg-amber-50/40 dark:bg-amber-500/[0.04]'
              : '';

            return (
              <tr
                key={row.strikePrice}
                className={
                  row.isATM
                    ? 'ring-1 ring-inset ring-[#00B386]/40'
                    : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                }
              >
                {showExtendedGreeks && (
                  <>
                    <td className={`py-2 px-2 text-right text-slate-600 dark:text-slate-300 ${ceItmBg}`}>
                      {row.ce.delta.toFixed(2)}
                    </td>
                    <td className={`py-2 px-2 text-right text-rose-500 hidden md:table-cell ${ceItmBg}`}>
                      {row.ce.theta.toFixed(2)}
                    </td>
                    <td className={`py-2 px-2 text-right text-slate-500 hidden lg:table-cell ${ceItmBg}`}>
                      {row.ce.vega.toFixed(2)}
                    </td>
                    <td className={`py-2 px-2 text-right text-slate-500 hidden xl:table-cell ${ceItmBg}`}>
                      {formatVolume(row.ce.openInterest || 0)}
                    </td>
                  </>
                )}

                {/* CE standard Groww columns */}
                <td className={`py-2 px-2 text-right text-slate-500 ${ceItmBg}`}>
                  {Number(row.ce.iv).toFixed(1)}%
                </td>
                <td className={`py-2 px-2 text-right text-slate-500 ${ceItmBg}`}>
                  ₹{Number(row.ce.bid).toFixed(2)}
                </td>
                <td className={`py-2 px-2 text-right text-slate-600 dark:text-slate-300 ${ceItmBg}`}>
                  ₹{Number(row.ce.ask).toFixed(2)}
                </td>
                <td
                  className={`py-2 px-2 text-right cursor-pointer transition-colors ${ceItmBg} ${
                    ceSelected ? 'bg-[#E6FAF4] dark:bg-emerald-500/20' : ''
                  }`}
                  onClick={() => onSelectContract?.(row.strikePrice, 'CE', row.ce)}
                >
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <span
                      className={`font-bold ${
                        row.ce.isITM
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      ₹{Number(row.ce.ltp).toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectContract?.(row.strikePrice, 'CE', row.ce);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-bold transition-colors cursor-pointer ${
                        ceSelected
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-[#00B386] text-white hover:bg-[#009973]'
                      }`}
                    >
                      Buy CE
                    </button>
                  </div>
                </td>

                {/* CENTER STRIKE COLUMN */}
                <td
                  className={`py-2 px-3 text-center font-bold border-x border-slate-200/70 dark:border-slate-800 ${
                    row.isATM
                      ? 'bg-[#E6FAF4] dark:bg-emerald-500/20 text-[#008f6b] dark:text-emerald-300'
                      : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-900 dark:text-white'
                  }`}
                >
                  <div className="flex flex-col items-center">
                    <span>{row.strikePrice}</span>
                    {row.isATM ? (
                      <span className="mt-0.5 px-1.5 py-0.2 rounded bg-[#00B386] text-white text-[9px] font-sans font-bold tracking-wide">
                        ATM
                      </span>
                    ) : (
                      <span className="text-[9px] font-sans font-medium text-slate-500 dark:text-slate-400">
                        {row.ce.moneyness} / {row.pe.moneyness}
                      </span>
                    )}
                  </div>
                </td>

                {/* PE standard Groww columns */}
                <td
                  className={`py-2 px-2 text-left cursor-pointer transition-colors ${peItmBg} ${
                    peSelected ? 'bg-rose-50 dark:bg-rose-500/20' : ''
                  }`}
                  onClick={() => onSelectContract?.(row.strikePrice, 'PE', row.pe)}
                >
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectContract?.(row.strikePrice, 'PE', row.pe);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-bold transition-colors cursor-pointer ${
                        peSelected
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-rose-500 text-white hover:bg-rose-600'
                      }`}
                    >
                      Buy PE
                    </button>
                    <span
                      className={`font-bold ${
                        row.pe.isITM
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      ₹{Number(row.pe.ltp).toFixed(2)}
                    </span>
                  </div>
                </td>
                <td className={`py-2 px-2 text-left text-slate-500 ${peItmBg}`}>
                  ₹{Number(row.pe.bid).toFixed(2)}
                </td>
                <td className={`py-2 px-2 text-left text-slate-600 dark:text-slate-300 ${peItmBg}`}>
                  ₹{Number(row.pe.ask).toFixed(2)}
                </td>
                <td className={`py-2 px-2 text-left text-slate-500 ${peItmBg}`}>
                  {Number(row.pe.iv).toFixed(1)}%
                </td>

                {showExtendedGreeks && (
                  <>
                    <td className={`py-2 px-2 text-left text-slate-500 hidden xl:table-cell ${peItmBg}`}>
                      {formatVolume(row.pe.openInterest || 0)}
                    </td>
                    <td className={`py-2 px-2 text-left text-slate-500 hidden lg:table-cell ${peItmBg}`}>
                      {row.pe.vega.toFixed(2)}
                    </td>
                    <td className={`py-2 px-2 text-left text-rose-500 hidden md:table-cell ${peItmBg}`}>
                      {row.pe.theta.toFixed(2)}
                    </td>
                    <td className={`py-2 px-2 text-left text-slate-600 dark:text-slate-300 ${peItmBg}`}>
                      {row.pe.delta.toFixed(2)}
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
