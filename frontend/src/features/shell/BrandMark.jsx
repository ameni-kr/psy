export function BrandMark({ size = 32, withName = false }) {
  return (
    <span className="brand">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="brand__mark">
        <defs>
          <linearGradient id="brand-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#a3ebe0" />
            <stop offset="1" stopColor="#8e9cf5" />
          </linearGradient>
        </defs>
        <rect x="0.5" y="0.5" width="31" height="31" rx="9.5" fill="rgba(148,178,222,0.08)" stroke="rgba(190,212,245,0.18)" />
        <path d="M7 17h3l2.2-6 3.6 12 3-9 1.7 3H25" fill="none" stroke="url(#brand-g)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {withName ? <span className="brand__name display">Anamnèse</span> : null}
    </span>
  )
}
