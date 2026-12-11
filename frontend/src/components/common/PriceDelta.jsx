import { formatINR, formatNumber, formatPercent } from '../../utils/formatters';

export default function PriceDelta({
  change,
  changePercent,
  showAmount = true,
  isCurrency = true,
  className = '',
  size = 'sm',
}) {
  const isPositive = Number(changePercent ?? change ?? 0) >= 0;
  const colorClass = isPositive
    ? 'text-[#00B386] dark:text-emerald-400'
    : 'text-rose-500 dark:text-rose-400';

  const textSize = size === 'xs' ? 'text-xs' : size === 'md' ? 'text-sm' : 'text-[13px]';

  return (
    <span
      className={`inline-flex items-center gap-1 font-medium font-mono-num ${colorClass} ${textSize} ${className}`}
    >
      <span className="text-[9px] leading-none" aria-hidden="true">
        {isPositive ? '▲' : '▼'}
      </span>
      {showAmount && typeof change === 'number' && (
        <span>
          {isCurrency
            ? formatINR(change, { showSign: true })
            : `${change >= 0 ? '+' : ''}${formatNumber(change, 2)}`}
        </span>
      )}
      {typeof changePercent === 'number' && (
        <span>
          {showAmount ? `(${formatPercent(changePercent)})` : formatPercent(changePercent)}
        </span>
      )}
    </span>
  );
}
