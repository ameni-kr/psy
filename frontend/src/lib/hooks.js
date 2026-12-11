import { useEffect, useRef, useState } from 'react'

/** Ferme un popover sur clic extérieur ou Échap. */
export function useDismiss(refs, onDismiss, enabled) {
  const cb = useRef(onDismiss)
  useEffect(() => {
    cb.current = onDismiss
  })
  useEffect(() => {
    if (!enabled) return
    const onPointer = (e) => {
      if (refs.every((r) => !r.current || !r.current.contains(e.target))) cb.current('outside')
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        cb.current('escape')
      }
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('keydown', onKey, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled])
}

export function useDebounced(value, delay = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}

/** Exécute `fn` toutes les `ms` tant que `ms` n'est pas null ; pause quand l'onglet est caché. */
export function useInterval(fn, ms) {
  const cb = useRef(fn)
  useEffect(() => {
    cb.current = fn
  })
  useEffect(() => {
    if (ms == null) return
    let t = null
    const start = () => {
      if (t == null) t = setInterval(() => cb.current(), ms)
    }
    const stop = () => {
      clearInterval(t)
      t = null
    }
    const onVis = () => {
      if (document.hidden) stop()
      else {
        cb.current()
        start()
      }
    }
    start()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [ms])
}
