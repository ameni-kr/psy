import { useCallback, useRef, useState } from 'react'
import { AlertTriangle, HelpCircle } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'
import { ConfirmContext } from './confirm-context'

export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null)
  const resolver = useRef(null)

  const confirm = useCallback((opts) => {
    return new Promise((resolve) => {
      resolver.current?.(false)
      resolver.current = resolve
      setState(opts)
    })
  }, [])

  const settle = (value) => {
    resolver.current?.(value)
    resolver.current = null
    setState(null)
  }

  const tone = state?.tone || 'default'
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        size="sm"
        tone={tone === 'danger' ? 'danger' : tone === 'warning' ? 'warning' : undefined}
        icon={tone === 'default' ? HelpCircle : AlertTriangle}
        title={state?.title}
        description={state?.message}
        onClose={() => settle(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => settle(false)}>
              {state?.cancelLabel || 'Annuler'}
            </Button>
            <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={() => settle(true)} data-autofocus>
              {state?.confirmLabel || 'Confirmer'}
            </Button>
          </>
        }
      />
    </ConfirmContext.Provider>
  )
}
