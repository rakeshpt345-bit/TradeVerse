export default function StockBadge({ symbol, shortCode, badgeBg = '#00B386', size = 'md' }) {
  const sizeMap = {
    sm: 'h-7 w-7 text-[10px] rounded-lg',
    md: 'h-9 w-9 text-xs rounded-xl',
    lg: 'h-11 w-11 text-sm rounded-xl',
  };

  return (
    <div
      className={`${
        sizeMap[size] || sizeMap.md
      } shrink-0 flex items-center justify-center font-bold text-white shadow-xs ring-1 ring-black/5 dark:ring-white/15`}
      style={{
        background: `linear-gradient(135deg, ${badgeBg}, ${badgeBg}dd)`,
      }}
      aria-hidden="true"
    >
      {shortCode || symbol?.slice(0, 3)}
    </div>
  );
}
