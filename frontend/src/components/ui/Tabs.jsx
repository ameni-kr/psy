import { useId, useRef } from 'react'
import { motion } from 'motion/react'

/** Onglets accessibles. tabs : [{ value, label, icon?, count? }] ; le contenu est rendu par le parent avec getPanelProps. */
export function Tabs({ tabs, value, onChange, label, idBase }) {
  const autoId = useId()
  const id = idBase || autoId
  const listRef = useRef(null)
  const onKeyDown = (e) => {
    const i = tabs.findIndex((t) => t.value === value)
    let next = null
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    if (next === null) return
    e.preventDefault()
    onChange(tabs[next].value)
    listRef.current?.querySelectorAll('[role="tab"]')[next]?.focus()
  }
  return (
    <div role="tablist" aria-label={label} className="tabs" ref={listRef} onKeyDown={onKeyDown}>
      {tabs.map((t) => {
        const selected = t.value === value
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`${id}-${t.value}`}
            aria-selected={selected}
            aria-controls={`${id}-${t.value}-panel`}
            tabIndex={selected ? 0 : -1}
            className={`tabs__tab ${selected ? 'is-selected' : ''}`}
            onClick={() => onChange(t.value)}
          >
            {selected ? <motion.span layoutId={`${id}-pill`} className="tabs__pill" transition={{ type: 'spring', bounce: 0.15, duration: 0.4 }} /> : null}
            <span className="tabs__label">
              {t.icon ? <t.icon size={14} strokeWidth={1.75} aria-hidden /> : null}
              {t.label}
              {t.count != null ? <span className="tabs__count">{t.count}</span> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function TabPanel({ idBase, value, children, className = '' }) {
  return (
    <div role="tabpanel" id={`${idBase}-${value}-panel`} aria-labelledby={`${idBase}-${value}`} tabIndex={0} className={`tabpanel ${className}`}>
      {children}
    </div>
  )
}
