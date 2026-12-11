import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { api } from '../../api'
import { Modal } from '../../components/ui/Modal'
import { Field, TextInput } from '../../components/ui/Field'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/toast-context'

const EMPTY = { current: '', next: '', confirm: '' }

export function ChangePasswordModal({ open, onClose }) {
  const toast = useToast()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const close = () => {
    if (busy) return
    setForm(EMPTY)
    setErrors({})
    onClose()
  }

  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.current) errs.current = 'Saisissez votre mot de passe actuel.'
    if (form.next.length < 10) errs.next = 'Au moins 10 caractères.'
    else if (form.next === form.current) errs.next = 'Le nouveau mot de passe doit être différent.'
    if (form.confirm !== form.next) errs.confirm = 'Les deux saisies ne correspondent pas.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      await api.changePassword(form.current, form.next)
      toast.success('Mot de passe modifié')
      setForm(EMPTY)
      onClose()
    } catch (err) {
      if (err.status === 400 || err.status === 401 || err.status === 403) setErrors({ current: err.message })
      else setErrors({ form: err.message })
    } finally {
      setBusy(false)
    }
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <Modal
      open={open}
      onClose={close}
      size="sm"
      icon={KeyRound}
      title="Changer le mot de passe"
      description="Utilisez au moins 10 caractères. Vous resterez connecté·e."
    >
      <form className="form-stack" onSubmit={submit} noValidate>
        <Field label="Mot de passe actuel" error={errors.current}>
          {(p) => <TextInput {...p} type="password" autoComplete="current-password" value={form.current} onChange={set('current')} data-autofocus />}
        </Field>
        <Field label="Nouveau mot de passe" error={errors.next} hint="10 caractères minimum.">
          {(p) => <TextInput {...p} type="password" autoComplete="new-password" value={form.next} onChange={set('next')} />}
        </Field>
        <Field label="Confirmer le nouveau mot de passe" error={errors.confirm}>
          {(p) => <TextInput {...p} type="password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />}
        </Field>
        {errors.form ? (
          <p className="field__error" role="alert">
            {errors.form}
          </p>
        ) : null}
        <div className="form-actions">
          <Button variant="ghost" onClick={close} disabled={busy}>
            Annuler
          </Button>
          <Button type="submit" variant="primary" loading={busy}>
            Modifier le mot de passe
          </Button>
        </div>
      </form>
    </Modal>
  )
}
