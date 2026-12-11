import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api'
import { useInterval } from '../../lib/hooks'

/** État du backend et d'Ollama (GET /health, sans authentification). */
export function HealthIndicator({ compact = false }) {
  const [health, setHealth] = useState(null) // null = inconnu
  const [down, setDown] = useState(false)

  const check = useCallback(() => {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 12000)
    api
      .health(ctrl.signal)
      .then((h) => {
        setHealth(h)
        setDown(false)
      })
      .catch(() => setDown(true))
      .finally(() => clearTimeout(t))
  }, [])

  useEffect(() => {
    check()
  }, [check])
  useInterval(check, 30000)

  let tone = 'pending'
  let label = 'Vérification du serveur…'
  let detail = null
  if (down) {
    tone = 'down'
    label = 'API injoignable'
    detail = 'Le serveur ne répond pas.'
  } else if (health) {
    tone = health.ollama ? 'up' : 'warn'
    label = health.ollama ? 'Moteur local prêt' : 'Ollama hors ligne'
    detail = health.ollama ? health.model : 'La génération de rapports est indisponible.'
  }

  return (
    <div className={`health health--${tone} ${compact ? 'health--compact' : ''}`} role="status" aria-live="polite" title={health ? `Whisper : ${health.whisper_model} · LLM : ${health.model}` : undefined}>
      <span className="health__dot" aria-hidden />
      <span className="health__text">
        <span className="health__label">{label}</span>
        {detail && !compact ? <span className="health__detail mono">{detail}</span> : null}
      </span>
    </div>
  )
}
