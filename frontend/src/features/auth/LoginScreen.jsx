import { useState } from 'react'
import { motion } from 'motion/react'
import { AlertCircle, ArrowRight, Lock, Mail, ShieldAlert } from 'lucide-react'
import { useAuth } from './auth-context'
import { Field, TextInput } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { BrandMark } from '../shell/BrandMark'
import { HealthIndicator } from '../shell/HealthIndicator'
import { easeOut } from '../../lib/motion'

export function LoginScreen() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null) // { kind: 'invalid'|'locked'|'other', message }
  const [fieldErrors, setFieldErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const fe = {}
    if (!email.trim()) fe.email = 'Saisissez votre adresse e-mail.'
    if (!password) fe.password = 'Saisissez votre mot de passe.'
    setFieldErrors(fe)
    if (Object.keys(fe).length) return
    setBusy(true)
    setError(null)
    try {
      await login(email.trim(), password)
    } catch (err) {
      if (err.status === 429) setError({ kind: 'locked', message: err.message || 'Trop de tentatives. Réessayez dans 15 minutes.' })
      else if (err.status === 401) setError({ kind: 'invalid', message: 'Identifiants invalides. Vérifiez votre e-mail et votre mot de passe.' })
      else setError({ kind: 'other', message: err.message })
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <motion.div className="login__intro" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.6, ease: easeOut } }}>
        <BrandMark size={40} />
        <h1 className="login__headline display">
          Le compte rendu,
          <br />
          <em>pas la saisie.</em>
        </h1>
        <p className="login__lede">
          Transcription et rédaction des consultations, entièrement sur ce poste. Aucune donnée ne quitte la machine.
        </p>
        <ul className="login__facts" aria-label="Fonctionnement">
          <li>
            <span className="mono">01</span> Enregistrement déposé
          </li>
          <li>
            <span className="mono">02</span> Transcription locale
          </li>
          <li>
            <span className="mono">03</span> Rapport relu et validé par vous
          </li>
        </ul>
      </motion.div>

      <motion.div
        className="bezel login__bezel"
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease: easeOut, delay: 0.08 } }}
      >
        <form className="glass login__card" onSubmit={submit} noValidate aria-describedby={error ? 'login-error' : undefined}>
          <div className="login__head">
            <h2 className="login__title display">Connexion</h2>
            <p className="faint">Accès réservé au personnel soignant.</p>
          </div>

          {error ? (
            <motion.div
              id="login-error"
              role="alert"
              className={`callout ${error.kind === 'locked' ? 'callout--warning' : 'callout--danger'}`}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {error.kind === 'locked' ? <ShieldAlert size={17} strokeWidth={1.75} aria-hidden /> : <AlertCircle size={17} strokeWidth={1.75} aria-hidden />}
              <div>
                <p className="callout__title">{error.kind === 'locked' ? 'Compte temporairement verrouillé' : error.kind === 'invalid' ? 'Connexion refusée' : 'Connexion impossible'}</p>
                <p className="callout__text">{error.message}</p>
              </div>
            </motion.div>
          ) : null}

          <Field label="Adresse e-mail" error={fieldErrors.email}>
            {(p) => (
              <TextInput
                {...p}
                icon={Mail}
                type="email"
                autoComplete="username"
                inputMode="email"
                placeholder="prenom.nom@cabinet.fr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
              />
            )}
          </Field>
          <Field label="Mot de passe" error={fieldErrors.password}>
            {(p) => (
              <TextInput
                {...p}
                icon={Lock}
                type="password"
                autoComplete="current-password"
                placeholder="••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
          </Field>

          <Button type="submit" variant="primary" size="lg" loading={busy} iconRight={ArrowRight} className="login__submit">
            Se connecter
          </Button>

          <div className="login__foot">
            <HealthIndicator compact />
          </div>
        </form>
      </motion.div>
    </main>
  )
}
