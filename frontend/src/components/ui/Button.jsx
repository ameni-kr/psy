import { forwardRef } from 'react'
import { Spinner } from './Spinner'

/**
 * variant : primary | secondary | ghost | danger | subtle-danger
 * size : sm | md | lg
 */
export const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading = false, className = '', children, disabled, type = 'button', ...rest },
  ref,
) {
  const iconOnly = !children
  return (
    <button
      ref={ref}
      type={type}
      className={`btn btn--${variant} btn--${size}${iconOnly ? ' btn--icon' : ''} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={size === 'sm' ? 13 : 15} /> : Icon ? <Icon aria-hidden size={size === 'sm' ? 14 : 16} strokeWidth={1.75} /> : null}
      {children ? <span className="btn__label">{children}</span> : null}
      {IconRight && !loading ? (
        <span className="btn__trail" aria-hidden>
          <IconRight size={14} strokeWidth={1.75} />
        </span>
      ) : null}
    </button>
  )
})
