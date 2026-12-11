/** tone : neutral | info | progress | accent | success | danger | warning */
export function Badge({ tone = 'neutral', children, dot = true, pulse = false, className = '' }) {
  return (
    <span className={`badge badge--${tone} ${className}`}>
      {dot ? <span className={`badge__dot ${pulse ? 'is-pulsing' : ''}`} aria-hidden /> : null}
      {children}
    </span>
  )
}
