import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { ToastContext } from './toast-context'
import { easeOut } from '../../lib/motion'

const ICONS = { success: CheckCircle2, error: XCircle, info: Info }
let seq = 0

function ToastItem({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false)
  const remaining = useRef(toast.duration)
  const started = useRef(0)

  useEffect(() => {
    if (paused || document.hidden) return
    started.current = Date.now()
    const t = setTimeout(() => onDismiss(toast.id), remaining.current)
    return () => {
      clearTimeout(t)
      remaining.current -= Date.now() - started.current
    }
  }, [paused, toast.id, onDismiss])

  const Icon = ICONS[toast.type] || Info
  return (
    <motion.li
      layout
      className={`toast toast--${toast.type}`}
      role={toast.type === 'error' ? 'alert' : 'status'}
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.3, ease: easeOut } }}
      exit={{ opacity: 0, x: 24, transition: { duration: 0.16, ease: easeOut } }}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon className="toast__icon" size={18} strokeWidth={1.75} aria-hidden />
      <div className="toast__body">
        <p className="toast__title">{toast.title}</p>
        {toast.description ? <p className="toast__desc">{toast.description}</p> : null}
      </div>
      <button type="button" className="icon-btn toast__close" aria-label="Fermer la notification" onClick={() => onDismiss(toast.id)}>
        <X size={14} strokeWidth={1.75} />
      </button>
    </motion.li>
  )
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const dismiss = useCallback((id) => setToasts((ts) => ts.filter((t) => t.id !== id)), [])

  const api = useMemo(() => {
    const push = (type) => (title, opts = {}) => {
      const id = ++seq
      const duration = opts.duration ?? (type === 'error' ? 7000 : 4200)
      setToasts((ts) => [...ts.slice(-3), { id, type, title, description: opts.description, duration }])
      return id
    }
    return { success: push('success'), error: push('error'), info: push('info'), dismiss }
  }, [dismiss])

  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <ol className="toaster" aria-label="Notifications">
          <AnimatePresence initial={false}>
            {toasts.map((t) => (
              <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
            ))}
          </AnimatePresence>
        </ol>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
