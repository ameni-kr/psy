import { useRef, useState } from 'react'
import { FilePlus2 } from 'lucide-react'
import { api } from '../../api'
import { Modal } from '../../components/ui/Modal'
import { Field, TextInput } from '../../components/ui/Field'
import { DatePicker } from '../../components/ui/DatePicker'
import { Dropzone } from '../../components/ui/Dropzone'
import { Switch } from '../../components/ui/Switch'
import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/toast-context'
import { AUDIO_EXTENSIONS, MAX_UPLOAD_MB } from '../../lib/constants'
import { toISODate } from '../../lib/format'

const initial = () => ({
  nom: '',
  prenom: '',
  naissance: '',
  date: toISODate(new Date()),
  file: null,
  generer: true,
})

export function NewConsultationModal({ open, onClose, onCreated }) {
  const toast = useToast()
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState({})
  const [progress, setProgress] = useState(null)
  const uploadRef = useRef(null)
  const busy = progress !== null
  const today = toISODate(new Date())

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined, form: undefined }))
  }

  const reset = () => {
    setForm(initial())
    setErrors({})
    setProgress(null)
  }

  const close = () => {
    if (busy) return
    reset()
    onClose()
  }

  const cancelUpload = () => uploadRef.current?.abort()

  const submit = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.nom.trim()) errs.nom = 'Le nom du patient est obligatoire.'
    if (!form.file) errs.file = 'Ajoutez l’enregistrement audio de la consultation.'
    setErrors(errs)
    if (Object.keys(errs).length) return

    const fd = new FormData()
    fd.append('patient_nom', form.nom.trim())
    if (form.prenom.trim()) fd.append('patient_prenom', form.prenom.trim())
    if (form.naissance) fd.append('patient_date_naissance', form.naissance)
    if (form.date) fd.append('date_consultation', form.date)
    fd.append('audio', form.file, form.file.name)

    setProgress(0)
    const up = api.createConsultation(fd, setProgress)
    uploadRef.current = up
    try {
      const created = await up.promise
      if (form.generer) {
        try {
          await api.generer(created.id)
          toast.success('Consultation créée', { description: 'La génération du compte rendu a démarré.' })
        } catch (err) {
          toast.error('Consultation créée, génération non lancée', { description: err.message })
        }
      } else {
        toast.success('Consultation créée')
      }
      reset()
      onCreated(created)
    } catch (err) {
      setProgress(null)
      if (err.status === -1) return
      setErrors({ form: err.message })
    } finally {
      uploadRef.current = null
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!busy}
      size="lg"
      icon={FilePlus2}
      title="Nouvelle consultation"
      description="Identifiez le patient puis déposez l’enregistrement. Le traitement reste entièrement local."
    >
      <form className="form-stack" onSubmit={submit} noValidate>
        <fieldset className="fieldset" disabled={busy}>
          <legend className="fieldset__legend">Patient</legend>
          <div className="form-grid">
            <Field label="Nom" required error={errors.nom}>
              {(p) => <TextInput {...p} value={form.nom} onChange={(e) => set('nom', e.target.value)} autoComplete="off" data-autofocus placeholder="Durand" />}
            </Field>
            <Field label="Prénom" optional>
              {(p) => <TextInput {...p} value={form.prenom} onChange={(e) => set('prenom', e.target.value)} autoComplete="off" placeholder="Camille" />}
            </Field>
            <Field label="Date de naissance" optional>
              {(p) => <DatePicker id={p.id} aria-describedby={p['aria-describedby']} value={form.naissance} onChange={(v) => set('naissance', v)} max={today} placeholder="JJ / MM / AAAA" />}
            </Field>
            <Field label="Date de la consultation">
              {(p) => <DatePicker id={p.id} value={form.date} onChange={(v) => set('date', v)} max={today} clearable={false} />}
            </Field>
          </div>
        </fieldset>

        <Field label="Enregistrement audio" required error={errors.file}>
          {(p) => (
            <Dropzone
              id={p.id}
              aria-describedby={p['aria-describedby']}
              aria-label="Déposer ou choisir un fichier audio"
              file={form.file}
              onFile={(f) => set('file', f)}
              onError={(msg) => setErrors((e) => ({ ...e, file: msg }))}
              accept={AUDIO_EXTENSIONS}
              maxMB={MAX_UPLOAD_MB}
              progress={progress}
              disabled={busy}
              error={errors.file}
            />
          )}
        </Field>

        <div className="option-card">
          <Switch
            checked={form.generer}
            onChange={(v) => set('generer', v)}
            disabled={busy}
            label="Lancer la génération"
            description="Normalisation, transcription puis rédaction du compte rendu dès la fin de l’envoi."
          />
        </div>

        {errors.form ? (
          <p className="field__error" role="alert">
            {errors.form}
          </p>
        ) : null}

        <div className="form-actions">
          {busy ? (
            <Button variant="ghost" onClick={cancelUpload} disabled={progress >= 100}>
              Annuler l’envoi
            </Button>
          ) : (
            <Button variant="ghost" onClick={close}>
              Annuler
            </Button>
          )}
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? (progress < 100 ? `Envoi… ${progress} %` : 'Finalisation…') : 'Créer la consultation'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
