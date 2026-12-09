export default function TradeVerseLogo({ size = 'md', showTagline = false, className = '' }) {
  const iconSizes = {
    sm: 'h-7 w-7',
    md: 'h-8 w-8',
    lg: 'h-10 w-10',
  };
  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconSizes[size] || iconSizes.md} shrink-0`}
        aria-hidden="true"
      >
        {/* Ascending growth bars + curved upward arrow matching TradeVerse emblem */}
        <rect x="4" y="25" width="7" height="11" rx="2.5" fill="#10B981" />
        <rect x="15" y="19" width="7" height="17" rx="2.5" fill="#00B386" />
        <rect x="26" y="12" width="7" height="24" rx="2.5" fill="#059669" />
        <path
          d="M5 19C12 17 20 12 29 4"
          stroke="#00B386"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M23.5 4H29.5V10"
          stroke="#00B386"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="leading-none">
        <span
          className={`font-display font-extrabold tracking-tight ${
            textSizes[size] || textSizes.md
          }`}
        >
          <span className="text-slate-900 dark:text-white">Trade</span>
          <span className="text-[#00B386] dark:text-emerald-400">Verse</span>
        </span>
        {showTagline && (
          <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
            Learn. Trade. Grow.
          </span>
        )}
      </div>
    </div>
  );
}
