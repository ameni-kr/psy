import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useDismiss } from '../../lib/hooks'
import { popover } from '../../lib/motion'
import { formatLongDate, parseDate, toISODate } from '../../lib/format'

const WEEKDAYS = ['lu', 'ma', 'me', 'je', 've', 'sa', 'di']
const monthFmt = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })
const triggerFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const addMonths = (d, n) => {
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()
  return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last))
}
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

function monthGrid(view) {
  const first = new Date(view.getFullYear(), view.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7 // lundi en premier
  const start = addDays(first, -offset)
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

/**
 * Sélecteur de date personnalisé. value : « AAAA-MM-JJ » | ''.
 */
export function DatePicker({ value, onChange, id: idProp, placeholder = 'Choisir une date', min, max, clearable = true, disabled, ...aria }) {
  const autoId = useId()
  const id = idProp || autoId
  const selected = parseDate(value)
  const minD = min ? startOfDay(parseDate(min)) : null
  const maxD = max ? startOfDay(parseDate(max)) : null
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState('days')
  const [focus, setFocus] = useState(() => selected || new Date())
  const wrapRef = useRef(null)
  const btnRef = useRef(null)
  const gridRef = useRef(null)

  useDismiss([wrapRef], () => setOpen(false), open)

  const outOfRange = (d) => (minD && d < minD) || (maxD && d > maxD)

  useEffect(() => {
    if (!open || mode !== 'days') return
    gridRef.current?.querySelector('[data-focus="true"]')?.focus()
  }, [focus, open, mode])

  const openPicker = () => {
    if (disabled) return
    const base = selected || (maxD && new Date() > maxD ? maxD : new Date())
    setFocus(base)
    setMode('days')
    setOpen(true)
  }

  const pick = (d) => {
    if (outOfRange(d)) return
    onChange(toISODate(d))
    setOpen(false)
    btnRef.current?.focus()
  }

  const onGridKey = (e) => {
    const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (map[e.key] !== undefined) {
      e.preventDefault()
      setFocus((f) => addDays(f, map[e.key]))
    } else if (e.key === 'PageUp') {
      e.preventDefault()
      setFocus((f) => addMonths(f, e.shiftKey ? -12 : -1))
    } else if (e.key === 'PageDown') {
      e.preventDefault()
      setFocus((f) => addMonths(f, e.shiftKey ? 12 : 1))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setFocus((f) => addDays(f, -((f.getDay() + 6) % 7)))
    } else if (e.key === 'End') {
      e.preventDefault()
      setFocus((f) => addDays(f, 6 - ((f.getDay() + 6) % 7)))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      pick(focus)
    }
  }

  const days = monthGrid(focus)
  const today = new Date()
  const yearStart = focus.getFullYear() - (focus.getFullYear() % 12)
  const years = Array.from({ length: 12 }, (_, i) => yearStart + i)

  return (
    <div ref={wrapRef} className={`datepicker ${open ? 'is-open' : ''}`}>
      <div className="datepicker__field">
        <button
          ref={btnRef}
          id={id}
          type="button"
          className="select__trigger datepicker__trigger"
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : openPicker())}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && !open) {
              e.preventDefault()
              openPicker()
            }
          }}
          {...aria}
        >
          <CalendarDays size={15} strokeWidth={1.75} className="select__icon" aria-hidden />
          <span className={`select__value ${selected ? '' : 'is-placeholder'}`}>{selected ? triggerFmt.format(selected) : placeholder}</span>
        </button>
        {clearable && selected && !disabled ? (
          <button type="button" className="datepicker__clear" aria-label="Effacer la date" onClick={() => onChange('')}>
            <X size={14} strokeWidth={1.75} />
          </button>
        ) : null}
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-modal="false"
            aria-label="Choisir une date"
            className="popover datepicker__panel"
            style={{ transformOrigin: 'top left' }}
            {...popover}
          >
            <div className="datepicker__head">
              <button
                type="button"
                className="datepicker__title"
                aria-live="polite"
                onClick={() => setMode((m) => (m === 'days' ? 'years' : 'days'))}
                aria-label={mode === 'days' ? `${monthFmt.format(focus)}, choisir l'année` : 'Revenir aux jours'}
              >
                {mode === 'days' ? monthFmt.format(focus) : `${yearStart} – ${yearStart + 11}`}
              </button>
              <div className="datepicker__nav">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={mode === 'days' ? 'Mois précédent' : 'Années précédentes'}
                  onClick={() => setFocus((f) => addMonths(f, mode === 'days' ? -1 : -144))}
                >
                  <ChevronLeft size={16} strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={mode === 'days' ? 'Mois suivant' : 'Années suivantes'}
                  onClick={() => setFocus((f) => addMonths(f, mode === 'days' ? 1 : 144))}
                >
                  <ChevronRight size={16} strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {mode === 'days' ? (
              <div role="grid" ref={gridRef} className="datepicker__grid" onKeyDown={onGridKey} aria-label={monthFmt.format(focus)}>
                <div role="row" className="datepicker__row datepicker__weekdays">
                  {WEEKDAYS.map((w) => (
                    <span role="columnheader" key={w} className="datepicker__wd">
                      {w}
                    </span>
                  ))}
                </div>
                {Array.from({ length: 6 }, (_, r) => (
                  <div role="row" key={r} className="datepicker__row">
                    {days.slice(r * 7, r * 7 + 7).map((d) => {
                      const outside = d.getMonth() !== focus.getMonth()
                      const isSel = sameDay(d, selected)
                      const isFocus = sameDay(d, focus)
                      const off = outOfRange(d)
                      return (
                        <span role="gridcell" key={d.toISOString()} aria-selected={isSel}>
                          <button
                            type="button"
                            tabIndex={isFocus ? 0 : -1}
                            data-focus={isFocus}
                            disabled={off}
                            aria-label={formatLongDate(d)}
                            aria-current={sameDay(d, today) ? 'date' : undefined}
                            className={`datepicker__day ${outside ? 'is-outside' : ''} ${isSel ? 'is-selected' : ''} ${sameDay(d, today) ? 'is-today' : ''}`}
                            onClick={() => pick(d)}
                          >
                            {d.getDate()}
                          </button>
                        </span>
                      )
                    })}
                  </div>
                ))}
              </div>
            ) : (
              <div className="datepicker__years" role="listbox" aria-label="Années">
                {years.map((y) => (
                  <button
                    key={y}
                    type="button"
                    role="option"
                    aria-selected={selected?.getFullYear() === y}
                    className={`datepicker__year ${focus.getFullYear() === y ? 'is-selected' : ''}`}
                    disabled={(maxD && y > maxD.getFullYear()) || (minD && y < minD.getFullYear())}
                    onClick={() => {
                      setFocus((f) => new Date(y, f.getMonth(), Math.min(f.getDate(), 28)))
                      setMode('days')
                    }}
                  >
                    {y}
                  </button>
                ))}
              </div>
            )}

            <div className="datepicker__foot">
              <button
                type="button"
                className="link-btn"
                disabled={outOfRange(startOfDay(today))}
                onClick={() => pick(startOfDay(today))}
              >
                Aujourd’hui
              </button>
              {clearable && selected ? (
                <button type="button" className="link-btn link-btn--muted" onClick={() => { onChange(''); setOpen(false); btnRef.current?.focus() }}>
                  Effacer
                </button>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
