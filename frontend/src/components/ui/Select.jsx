import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import { useDismiss } from '../../lib/hooks'
import { popover } from '../../lib/motion'

/**
 * Liste déroulante personnalisée (pattern ARIA « select-only combobox »).
 * options : [{ value, label, description? }]
 */
export function Select({ value, onChange, options, id: idProp, placeholder = 'Choisir…', disabled, size = 'md', icon: Icon, className = '', ...aria }) {
  const autoId = useId()
  const id = idProp || autoId
  const listId = `${id}-list`
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrapRef = useRef(null)
  const btnRef = useRef(null)
  const listRef = useRef(null)
  const typeahead = useRef({ s: '', t: 0 })
  const selectedIndex = options.findIndex((o) => o.value === value)
  const selected = options[selectedIndex]

  useDismiss([wrapRef], () => setOpen(false), open)

  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector(`[data-index="${active}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const openList = () => {
    if (disabled) return
    setActive(selectedIndex >= 0 ? selectedIndex : 0)
    setOpen(true)
  }
  const choose = (i) => {
    const o = options[i]
    if (!o || o.disabled) return
    onChange(o.value)
    setOpen(false)
    btnRef.current?.focus()
  }

  const onKeyDown = (e) => {
    if (disabled) return
    const last = options.length - 1
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        openList()
      }
      return
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setActive((a) => Math.min(last, a + 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setActive((a) => Math.max(0, a - 1))
        break
      case 'Home':
        e.preventDefault()
        setActive(0)
        break
      case 'End':
        e.preventDefault()
        setActive(last)
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        choose(active)
        break
      case 'Tab':
        setOpen(false)
        break
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const now = Date.now()
          const t = typeahead.current
          t.s = now - t.t > 600 ? e.key.toLowerCase() : t.s + e.key.toLowerCase()
          t.t = now
          const i = options.findIndex((o) => o.label.toLowerCase().startsWith(t.s))
          if (i >= 0) setActive(i)
        }
    }
  }

  return (
    <div ref={wrapRef} className={`select select--${size} ${open ? 'is-open' : ''} ${className}`}>
      <button
        ref={btnRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
        disabled={disabled}
        className="select__trigger"
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        {...aria}
      >
        {Icon ? <Icon size={15} strokeWidth={1.75} className="select__icon" aria-hidden /> : null}
        <span className={`select__value ${selected ? '' : 'is-placeholder'}`}>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={15} strokeWidth={1.75} className="select__chevron" aria-hidden />
      </button>
      <AnimatePresence>
        {open ? (
          <motion.ul
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={id}
            className="popover select__list"
            style={{ transformOrigin: 'top center' }}
            {...popover}
          >
            {options.map((o, i) => (
              <li
                key={String(o.value)}
                id={`${id}-opt-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.value === value}
                aria-disabled={o.disabled || undefined}
                className={`select__option ${i === active ? 'is-active' : ''}`}
                onPointerMove={() => setActive(i)}
                onClick={() => choose(i)}
              >
                <span className="select__option-text">
                  {o.label}
                  {o.description ? <small>{o.description}</small> : null}
                </span>
                {o.value === value ? <Check size={15} strokeWidth={2} aria-hidden className="select__check" /> : null}
              </li>
            ))}
          </motion.ul>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
