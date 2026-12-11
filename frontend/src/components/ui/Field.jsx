import { forwardRef, useId, useLayoutEffect, useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

/** Enveloppe libellé + aide + erreur ; fournit les id ARIA à l'enfant via render-prop. */
export function Field({ label, hint, error, required, optional, children, className = '' }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className={`field ${error ? 'field--error' : ''} ${className}`}>
      {label ? (
        <label className="field__label" htmlFor={id} id={`${id}-label`}>
          {label}
          {required ? <span className="field__req" aria-hidden> *</span> : null}
          {optional ? <span className="field__opt">facultatif</span> : null}
        </label>
      ) : null}
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {hint && !error ? (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="field__error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export const TextInput = forwardRef(function TextInput({ icon: Icon, className = '', type = 'text', trailing, ...rest }, ref) {
  const [reveal, setReveal] = useState(false)
  const isPassword = type === 'password'
  return (
    <div className={`input ${Icon ? 'input--icon' : ''} ${className}`}>
      {Icon ? <Icon className="input__icon" aria-hidden size={16} strokeWidth={1.75} /> : null}
      <input ref={ref} className="input__control" type={isPassword && reveal ? 'text' : type} {...rest} />
      {isPassword ? (
        <button
          type="button"
          className="input__action"
          onClick={() => setReveal((v) => !v)}
          aria-label={reveal ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={reveal}
        >
          {reveal ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
        </button>
      ) : null}
      {trailing}
    </div>
  )
})

/** Zone de texte qui grandit avec son contenu. */
export function TextArea({ value, minRows = 3, className = '', ...rest }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return <textarea ref={ref} rows={minRows} value={value} className={`textarea ${className}`} {...rest} />
}
