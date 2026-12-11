import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { RefreshCw, ServerCrash, UserPlus, Users } from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../auth/auth-context'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Select } from '../../components/ui/Select'
import { Switch } from '../../components/ui/Switch'
import { Skeleton } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'
import { Modal } from '../../components/ui/Modal'
import { Field, TextInput } from '../../components/ui/Field'
import { useToast } from '../../components/ui/toast-context'
import { useConfirm } from '../../components/ui/confirm-context'
import { ROLES } from '../../lib/constants'
import { formatDateTime, initials } from '../../lib/format'
import { easeOut } from '../../lib/motion'

const EMPTY = { full_name: '', email: '', password: '', role: 'clinician' }

function CreateUserModal({ open, onClose, onCreated }) {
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
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined, form: undefined }))
  }

  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.full_name.trim()) errs.full_name = 'Le nom est obligatoire.'
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errs.email = 'Adresse e-mail invalide.'
    if (form.password.length < 10) errs.password = 'Au moins 10 caractères.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const u = await api.createUser({ ...form, email: form.email.trim(), full_name: form.full_name.trim() })
      toast.success('Compte créé', { description: `${u.full_name} peut maintenant se connecter.` })
      setForm(EMPTY)
      onCreated(u)
    } catch (err) {
      if (err.status === 409) setErrors({ email: err.message })
      else setErrors({ form: err.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={close} dismissible={!busy} icon={UserPlus} title="Nouvel utilisateur" description="Communiquez le mot de passe initial de façon sûre ; l’utilisateur pourra le changer depuis son menu.">
      <form className="form-stack" onSubmit={submit} noValidate>
        <div className="form-grid">
          <Field label="Nom complet" required error={errors.full_name}>
            {(p) => <TextInput {...p} value={form.full_name} onChange={(e) => set('full_name', e.target.value)} placeholder="Dr Camille Martin" data-autofocus autoComplete="off" />}
          </Field>
          <Field label="Adresse e-mail" required error={errors.email}>
            {(p) => <TextInput {...p} type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="c.martin@cabinet.fr" autoComplete="off" />}
          </Field>
          <Field label="Mot de passe initial" required error={errors.password} hint="10 caractères minimum.">
            {(p) => <TextInput {...p} type="password" value={form.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" />}
          </Field>
          <Field label="Rôle">
            {(p) => <Select id={p.id} value={form.role} onChange={(v) => set('role', v)} options={ROLES} />}
          </Field>
        </div>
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
            Créer le compte
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function UsersPage() {
  const { user: me } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [tick, setTick] = useState(0)
  const [result, setResult] = useState({ key: -1, users: [], error: null })
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(null)

  useEffect(() => {
    let alive = true
    api
      .listUsers()
      .then((data) => alive && setResult({ key: tick, users: data, error: null }))
      .catch((e) => alive && setResult({ key: tick, users: [], error: e.message }))
    return () => {
      alive = false
    }
  }, [tick])

  const state = result.key !== tick ? 'loading' : result.error ? 'error' : 'ready'
  const users = result.users
  const error = result.error
  const load = () => setTick((t) => t + 1)
  const setUsers = (fn) => setResult((r) => ({ ...r, users: fn(r.users) }))

  const patch = async (u, change, successMsg) => {
    setPending(u.id)
    try {
      const updated = await api.updateUser(u.id, change)
      setUsers((list) => list.map((x) => (x.id === u.id ? updated : x)))
      toast.success(successMsg)
    } catch (e) {
      toast.error('Modification impossible', { description: e.message })
    } finally {
      setPending(null)
    }
  }

  const toggleActive = async (u, value) => {
    if (!value) {
      const ok = await confirm({
        title: `Désactiver ${u.full_name} ?`,
        message: 'Ce compte ne pourra plus se connecter. Ses consultations sont conservées.',
        confirmLabel: 'Désactiver',
        tone: 'warning',
      })
      if (!ok) return
    }
    patch(u, { is_active: value }, value ? 'Compte réactivé' : 'Compte désactivé')
  }

  return (
    <div className="page">
      <header className="page__head">
        <div className="page__titles">
          <p className="eyebrow">Administration</p>
          <h1 className="page__title display">Utilisateurs</h1>
          <p className="page__sub">{state === 'ready' ? `${users.length} compte${users.length > 1 ? 's' : ''} · ${users.filter((u) => u.is_active).length} actif${users.filter((u) => u.is_active).length > 1 ? 's' : ''}` : '\u00a0'}</p>
        </div>
        <Button variant="primary" icon={UserPlus} onClick={() => setOpen(true)}>
          Nouvel utilisateur
        </Button>
      </header>

      <section className="glass list-card">
        {state === 'loading' ? (
          <div className="table-wrap">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="urow urow--skeleton">
                <Skeleton width={36} height={36} radius={12} />
                <div style={{ display: 'grid', gap: 6, flex: 1 }}>
                  <Skeleton width="30%" height={12} />
                  <Skeleton width="40%" height={10} />
                </div>
                <Skeleton width={120} height={30} radius={999} />
              </div>
            ))}
          </div>
        ) : state === 'error' ? (
          <EmptyState icon={ServerCrash} tone="danger" title="Liste indisponible" action={<Button icon={RefreshCw} onClick={load}>Réessayer</Button>}>
            {error}
          </EmptyState>
        ) : users.length === 0 ? (
          <EmptyState icon={Users} title="Aucun utilisateur" action={<Button variant="primary" icon={UserPlus} onClick={() => setOpen(true)}>Nouvel utilisateur</Button>} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Utilisateur</th>
                  <th scope="col">Rôle</th>
                  <th scope="col" className="hide-sm">Dernière connexion</th>
                  <th scope="col" className="hide-sm">Créé le</th>
                  <th scope="col">Actif</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u, i) => {
                  const self = u.id === me?.id
                  return (
                    <motion.tr key={u.id} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.3, ease: easeOut, delay: i * 0.03 } }} className={u.is_active ? '' : 'is-inactive'}>
                      <td>
                        <div className="ucell">
                          <span className="avatar" aria-hidden>
                            {initials(u.full_name || u.email)}
                          </span>
                          <div>
                            <p className="ucell__name">
                              {u.full_name}
                              {self ? <Badge tone="accent" dot={false} className="ucell__you">vous</Badge> : null}
                            </p>
                            <p className="ucell__email faint">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td style={{ width: 210 }}>
                        <Select
                          size="sm"
                          value={u.role}
                          options={ROLES}
                          disabled={self || pending === u.id}
                          onChange={(role) => role !== u.role && patch(u, { role }, 'Rôle mis à jour')}
                          aria-label={`Rôle de ${u.full_name}`}
                        />
                      </td>
                      <td className="hide-sm faint">{u.last_login_at ? formatDateTime(u.last_login_at) : 'Jamais'}</td>
                      <td className="hide-sm faint">{formatDateTime(u.created_at)}</td>
                      <td>
                        <Switch
                          size="sm"
                          checked={u.is_active}
                          disabled={self || pending === u.id}
                          onChange={(v) => toggleActive(u, v)}
                        />
                        <span className="sr-only">{u.is_active ? 'Compte actif' : 'Compte désactivé'}</span>
                      </td>
                    </motion.tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateUserModal
        open={open}
        onClose={() => setOpen(false)}
        onCreated={(u) => {
          setUsers((list) => [...list, u])
          setOpen(false)
        }}
      />
    </div>
  )
}
