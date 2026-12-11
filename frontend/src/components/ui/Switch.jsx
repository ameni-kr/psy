import { useId } from 'react'

export function Switch({ checked, onChange, label, description, disabled, size = 'md' }) {
  const id = useId()
  return (
    <div className={`switch-row ${disabled ? 'is-disabled' : ''}`}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-d` : undefined}
        aria-label={label ? undefined : 'Activer'}
        disabled={disabled}
        className={`switch switch--${size}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch__thumb" />
      </button>
      {label ? (
        <label htmlFor={id} className="switch-row__text">
          <span className="switch-row__label">{label}</span>
          {description ? (
            <span className="switch-row__desc" id={`${id}-d`}>
              {description}
            </span>
          ) : null}
        </label>
      ) : null}
    </div>
  )
}
