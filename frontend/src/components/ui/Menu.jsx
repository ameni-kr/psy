import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useDismiss } from '../../lib/hooks'
import { popover } from '../../lib/motion'

/**
 * Menu d'actions accessible. items : [{ label, icon, onSelect, tone? } | { separator: true }]
 * trigger : (props) => élément bouton
 */
export function Menu({ trigger, items, align = 'start', placement = 'bottom', header }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const menuRef = useRef(null)
  const btnRef = useRef(null)
  const actionable = items.map((it, i) => (it.separator ? null : i)).filter((i) => i !== null)

  useDismiss([wrapRef], () => setOpen(false), open)

  useEffect(() => {
    if (open) menuRef.current?.querySelector('[role="menuitem"]')?.focus()
  }, [open])

  const focusItem = (dir) => {
    const nodes = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])]
    const i = nodes.indexOf(document.activeElement)
    const next = dir === 'first' ? 0 : dir === 'last' ? nodes.length - 1 : (i + dir + nodes.length) % nodes.length
    nodes[next]?.focus()
  }

  const onMenuKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      focusItem(1)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      focusItem(-1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      focusItem('first')
    } else if (e.key === 'End') {
      e.preventDefault()
      focusItem('last')
    } else if (e.key === 'Tab') setOpen(false)
    else if (e.key === 'Escape') btnRef.current?.focus()
  }

  return (
    <div ref={wrapRef} className="menu">
      {trigger({
        ref: btnRef,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': `${id}-menu`,
        onClick: () => setOpen((o) => !o),
        onKeyDown: (e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setOpen(true)
          }
        },
      })}
      <AnimatePresence>
        {open ? (
          <motion.div
            ref={menuRef}
            id={`${id}-menu`}
            role="menu"
            className={`popover menu__list menu__list--${align} menu__list--${placement}`}
            style={{ transformOrigin: `${placement === 'top' ? 'bottom' : 'top'} ${align === 'end' ? 'right' : 'left'}` }}
            onKeyDown={onMenuKey}
            {...popover}
          >
            {header}
            {items.map((it, i) =>
              it.separator ? (
                <div key={`sep-${i}`} role="separator" className="menu__sep" />
              ) : (
                <button
                  key={it.label}
                  type="button"
                  role="menuitem"
                  tabIndex={actionable[0] === i ? 0 : -1}
                  className={`menu__item ${it.tone === 'danger' ? 'menu__item--danger' : ''}`}
                  onClick={() => {
                    setOpen(false)
                    btnRef.current?.focus()
                    it.onSelect()
                  }}
                >
                  {it.icon ? <it.icon size={15} strokeWidth={1.75} aria-hidden /> : null}
                  {it.label}
                </button>
              ),
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
