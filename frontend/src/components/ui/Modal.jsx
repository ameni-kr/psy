import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { easeOut } from '../../lib/motion'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

let openCount = 0

function ModalPanel({ onClose, title, description, children, footer, size, dismissible, icon: Icon, tone }) {
  const id = useId()
  const panelRef = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const previous = document.activeElement
    openCount++
    document.body.style.overflow = 'hidden'
    const panel = panelRef.current
    const first = panel?.querySelector('[data-autofocus]') || panel?.querySelector(FOCUSABLE)
    ;(first || panel)?.focus()
    return () => {
      openCount--
      if (!openCount) document.body.style.overflow = ''
      if (previous && previous.focus) previous.focus()
    }
  }, [])

  const onKeyDown = (e) => {
    if (e.key === 'Escape' && dismissible) {
      e.stopPropagation()
      closeRef.current?.()
    }
    if (e.key !== 'Tab') return
    const nodes = [...panelRef.current.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null)
    if (!nodes.length) return
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="modal-root" onKeyDown={onKeyDown}>
      <motion.div
        className="modal-scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.2 } }}
        exit={{ opacity: 0, transition: { duration: 0.16 } }}
        onClick={dismissible ? () => closeRef.current?.() : undefined}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={description ? `${id}-d` : undefined}
        tabIndex={-1}
        className={`modal modal--${size} ${tone ? `modal--${tone}` : ''}`}
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.26, ease: easeOut } }}
        exit={{ opacity: 0, scale: 0.98, y: 4, transition: { duration: 0.15, ease: easeOut } }}
      >
        <header className="modal__head">
          {Icon ? (
            <span className={`modal__icon ${tone ? `modal__icon--${tone}` : ''}`} aria-hidden>
              <Icon size={18} strokeWidth={1.75} />
            </span>
          ) : null}
          <div className="modal__titles">
            <h2 id={`${id}-t`} className="modal__title">
              {title}
            </h2>
            {description ? (
              <p id={`${id}-d`} className="modal__desc">
                {description}
              </p>
            ) : null}
          </div>
          {dismissible ? (
            <button type="button" className="icon-btn modal__close" aria-label="Fermer" onClick={() => closeRef.current?.()}>
              <X size={17} strokeWidth={1.75} />
            </button>
          ) : null}
        </header>
        {children ? <div className="modal__body">{children}</div> : null}
        {footer ? <footer className="modal__foot">{footer}</footer> : null}
      </motion.div>
    </div>
  )
}

/** Fenêtre modale accessible (piège de focus, Échap, restauration du focus). */
export function Modal({ open, size = 'md', dismissible = true, ...props }) {
  return createPortal(
    <AnimatePresence>{open ? <ModalPanel key="modal" size={size} dismissible={dismissible} {...props} /> : null}</AnimatePresence>,
    document.body,
  )
}
