import { motion } from 'motion/react'
import { AlertTriangle, Check } from 'lucide-react'
import { JOB_STEPS } from '../../lib/constants'
import { Progress } from '../../components/ui/Progress'

/** Étapes du traitement : Normalisation → Transcription → Génération. */
export function JobStepper({ job }) {
  const failed = job?.status === 'failed'
  const queued = job?.status === 'queued'
  const currentIndex = JOB_STEPS.findIndex((s) => s.key === job?.step)

  const stateOf = (i) => {
    if (job?.status === 'done') return 'done'
    if (queued || currentIndex < 0) return 'todo'
    if (i < currentIndex) return 'done'
    if (i === currentIndex) return failed ? 'failed' : 'active'
    return 'todo'
  }

  const heading = queued
    ? "En file d'attente : une seule consultation est traitée à la fois."
    : failed
      ? 'Le traitement a échoué.'
      : `${JOB_STEPS[currentIndex]?.label || 'Traitement'} en cours…`

  return (
    <section className={`stepper ${failed ? 'is-failed' : ''}`} aria-label="Progression du traitement">
      <div className="stepper__top">
        <p className="stepper__heading" aria-live="polite">
          {heading}
        </p>
        {!failed ? <span className="stepper__pct mono">{queued ? '—' : `${Math.round(job?.progress ?? 0)} %`}</span> : null}
      </div>
      <ol className="stepper__steps">
        {JOB_STEPS.map((s, i) => {
          const st = stateOf(i)
          return (
            <li key={s.key} className={`step step--${st}`} aria-current={st === 'active' ? 'step' : undefined}>
              <span className="step__node" aria-hidden>
                {st === 'done' ? <Check size={13} strokeWidth={2.5} /> : st === 'failed' ? <AlertTriangle size={12} strokeWidth={2} /> : <span className="step__num mono">{i + 1}</span>}
                {st === 'active' ? <motion.span className="step__halo" animate={{ scale: [1, 1.6], opacity: [0.5, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }} /> : null}
              </span>
              <span className="step__text">
                <span className="step__label">{s.label}</span>
                <span className="step__detail">{s.detail}</span>
              </span>
              {i < JOB_STEPS.length - 1 ? <span className={`step__rail ${st === 'done' ? 'is-lit' : ''}`} aria-hidden /> : null}
            </li>
          )
        })}
      </ol>
      {failed ? (
        <p className="stepper__error" role="alert">
          {job?.error || 'Erreur inconnue.'}
        </p>
      ) : (
        <Progress value={queued ? null : job?.progress ?? 0} label="Progression globale" tone="accent" />
      )}
    </section>
  )
}
