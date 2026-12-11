export function Progress({ value, label, size = 'md', tone = 'accent' }) {
  const indeterminate = value === null || value === undefined
  const v = indeterminate ? 0 : Math.max(0, Math.min(100, value))
  return (
    <div
      className={`progress progress--${size} progress--${tone} ${indeterminate ? 'is-indeterminate' : ''}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : v}
    >
      <span className="progress__bar" style={indeterminate ? undefined : { transform: `scaleX(${v / 100})` }} />
    </div>
  )
}
