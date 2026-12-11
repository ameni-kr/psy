import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileQuestion,
  FileText,
  FolderOpen,
  LockOpen,
  MoreHorizontal,
  RefreshCw,
  Save,
  ServerCrash,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { api } from '../../api'
import { useAuth } from '../auth/auth-context'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { Menu } from '../../components/ui/Menu'
import { Skeleton } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'
import { AudioPlayer } from '../../components/ui/AudioPlayer'
import { TabPanel, Tabs } from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/toast-context'
import { useConfirm } from '../../components/ui/confirm-context'
import { StatusBadge } from './StatusBadge'
import { JobStepper } from './JobStepper'
import { ReportEditor } from './ReportEditor'
import { EMPTY_REPORT, REPORT_FIELDS, isJobActive } from '../../lib/constants'
import { age, formatDate, formatDateTime, formatLongDate, patientName } from '../../lib/format'
import { navigate, setNavigationGuard } from '../../lib/router'
import { useInterval } from '../../lib/hooks'
import { easeOut } from '../../lib/motion'

const pickFields = (r) => (r ? Object.fromEntries(REPORT_FIELDS.map((f) => [f.key, r[f.key] || ''])) : { ...EMPTY_REPORT })
const sameFields = (a, b) => REPORT_FIELDS.every((f) => (a?.[f.key] || '') === (b?.[f.key] || ''))

const SOURCE_LABEL = { llm: 'Rédigé par le modèle', medecin: 'Modifié par le clinicien', seed: 'Données de démonstration' }

function ReviewSkeleton() {
  return (
    <div className="page" aria-busy="true" aria-label="Chargement de la consultation">
      <Skeleton width={120} height={12} />
      <div className="review-head">
        <div className="review-head__titles">
          <Skeleton width={180} height={11} />
          <Skeleton width={320} height={34} radius={8} />
          <Skeleton width={240} height={12} />
        </div>
      </div>
      <div className="review-grid">
        <div className="review-side">
          <div className="glass panel">
            <Skeleton height={56} radius={14} />
          </div>
          <div className="glass panel">
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} width={`${70 + ((i * 13) % 30)}%`} height={11} style={{ marginBottom: 10 }} />
            ))}
          </div>
        </div>
        <div className="glass panel">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} style={{ marginBottom: 22 }}>
              <Skeleton width={160} height={12} style={{ marginBottom: 10 }} />
              <Skeleton height={72} radius={12} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Transcript({ text, jobActive }) {
  if (!text) {
    if (jobActive)
      return (
        <div className="transcript transcript--pending" aria-busy="true">
          <p className="faint">La transcription apparaîtra ici à la fin de l’étape de transcription.</p>
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} width={`${60 + ((i * 17) % 40)}%`} height={10} />
          ))}
        </div>
      )
    return <EmptyState icon={FileQuestion} title="Pas de transcription">Lancez la génération pour transcrire l’enregistrement.</EmptyState>
  }
  const words = text.trim().split(/\s+/).length
  return (
    <div className="transcript">
      <p className="transcript__meta mono">{words.toLocaleString('fr-FR')} mots · Whisper local</p>
      {text
        .split(/\n+/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i} className="transcript__p">
            {p}
          </p>
        ))}
    </div>
  )
}

function DossierInfo({ c }) {
  const r = c.rapport
  const rows = [
    ['Patient', patientName(c.patient)],
    ['Date de naissance', c.patient?.date_naissance ? `${formatLongDate(c.patient.date_naissance)} (${age(c.patient.date_naissance)} ans)` : '—'],
    ['Consultation', formatLongDate(c.date_consultation)],
    ['Dossier', c.case_id ? `#${c.case_id}` : `C-${String(c.id).padStart(4, '0')}`],
    ['Créée le', formatDateTime(c.created_at)],
    ['Compte rendu', r ? SOURCE_LABEL[r.source] || r.source : 'Aucun'],
    ['Dernière modification', r?.updated_at ? formatDateTime(r.updated_at) : '—'],
    ['Validation', r?.valide ? `${formatDateTime(r.approved_at)}${r.approved_by ? ` · ${r.approved_by.full_name}` : ''}` : 'Non validé'],
  ]
  return (
    <dl className="dossier">
      {rows.map(([k, v]) => (
        <div key={k} className="dossier__row">
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export function ReviewScreen({ id }) {
  const { isAdmin } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const tabsId = useId()

  const [detail, setDetail] = useState(null)
  const [loadState, setLoadState] = useState('loading') // loading | ready | error | notfound
  const [loadError, setLoadError] = useState(null)
  const [draft, setDraft] = useState(EMPTY_REPORT)
  const [job, setJob] = useState(null)
  const [tab, setTab] = useState('transcript')
  const [busy, setBusy] = useState(null) // nom de l'action en cours

  const rapport = detail?.rapport || null
  const saved = rapport ? pickFields(rapport) : null
  const jobActive = isJobActive(job)
  const readOnly = !!rapport?.valide || jobActive
  const dirty = !!rapport && !rapport.valide && !sameFields(draft, saved)

  const dirtyRef = useRef(false)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])
  const stepRef = useRef(null)

  const applyDetail = useCallback((d) => {
    setDetail(d)
    setJob(d.job || null)
    setDraft(pickFields(d.rapport))
    stepRef.current = d.job?.step || null
  }, [])

  const fetchDetail = useCallback(
    async (signal) => {
      try {
        const d = await api.getConsultation(id, signal)
        applyDetail(d)
        setLoadState('ready')
        return d
      } catch (e) {
        if (e.name === 'AbortError') return null
        if (e.status === 404) setLoadState('notfound')
        else {
          setLoadError(e.message)
          setLoadState('error')
        }
        return null
      }
    },
    [id, applyDetail],
  )

  useEffect(() => {
    const ctrl = new AbortController()
    api
      .getConsultation(id, ctrl.signal)
      .then((d) => {
        applyDetail(d)
        setLoadState('ready')
      })
      .catch((e) => {
        if (e.name === 'AbortError') return
        if (e.status === 404) setLoadState('notfound')
        else {
          setLoadError(e.message)
          setLoadState('error')
        }
      })
    return () => ctrl.abort()
  }, [id, applyDetail])

  // Garde : modifications non enregistrées (navigation interne + fermeture de l'onglet).
  useEffect(() => setNavigationGuard(() => dirtyRef.current), [])
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  // Suivi du traitement en arrière-plan (toutes les 2 s).
  useInterval(
    async () => {
      try {
        const j = await api.job(id)
        const prevStep = stepRef.current
        stepRef.current = j.step
        setJob(j)
        if (!isJobActive(j)) {
          await fetchDetail()
          if (j.status === 'done') toast.success('Compte rendu généré', { description: 'Relisez et corrigez avant validation.' })
          else if (j.status === 'failed') toast.error('Échec du traitement', { description: j.error || undefined })
        } else if (prevStep !== j.step && j.step === 'generation') {
          // La transcription vient de se terminer : on l'affiche sans attendre la fin.
          const d = await api.getConsultation(id)
          setDetail(d)
        }
      } catch {
        /* erreur réseau ponctuelle : nouvel essai au prochain tick */
      }
    },
    jobActive ? 2000 : null,
  )

  const save = useCallback(
    async ({ silent = false } = {}) => {
      setBusy('save')
      try {
        const r = await api.saveRapport(id, draft)
        setDetail((d) => ({ ...d, rapport: r, has_rapport: true }))
        if (!silent) toast.success('Brouillon enregistré')
        return r
      } catch (e) {
        toast.error('Enregistrement impossible', { description: e.message })
        return null
      } finally {
        setBusy(null)
      }
    },
    [id, draft, toast],
  )

  // Ctrl/Cmd + S : enregistrer le brouillon.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (dirtyRef.current && !busy) save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save, busy])

  const generate = async () => {
    const clinicianEdits = rapport?.source === 'medecin'
    if (rapport || dirty) {
      const ok = await confirm({
        title: 'Régénérer le compte rendu ?',
        message: clinicianEdits
          ? 'Ce compte rendu contient vos corrections. La régénération les remplacera définitivement par une nouvelle version produite par le modèle.'
          : dirty
            ? 'Vos modifications non enregistrées seront perdues et le compte rendu sera remplacé.'
            : 'Le compte rendu actuel sera remplacé par une nouvelle version.',
        confirmLabel: 'Régénérer',
        tone: clinicianEdits || dirty ? 'warning' : 'default',
      })
      if (!ok) return
    }
    setBusy('generate')
    try {
      const j = await api.generer(id, clinicianEdits)
      setDraft(pickFields(rapport))
      setJob(j && j.status ? j : { status: 'queued', step: null, progress: 0, error: null })
      stepRef.current = j?.step || null
      toast.info('Génération lancée', { description: 'Vous pouvez quitter cet écran, le traitement continue.' })
    } catch (e) {
      toast.error('Génération impossible', { description: e.message })
    } finally {
      setBusy(null)
    }
  }

  const approve = async () => {
    const ok = await confirm({
      title: 'Valider le compte rendu ?',
      message: `Le rapport sera verrouillé et le PDF pourra être téléchargé.${dirty ? ' Vos modifications seront enregistrées avant validation.' : ''} Seul un administrateur pourra le rouvrir.`,
      confirmLabel: 'Valider',
    })
    if (!ok) return
    if (dirty && !(await save({ silent: true }))) return
    setBusy('approve')
    try {
      const r = await api.valider(id)
      setDetail((d) => ({ ...d, rapport: r, valide: true, statut: 'valide' }))
      setDraft(pickFields(r))
      toast.success('Compte rendu validé', { description: 'Le PDF est disponible.' })
    } catch (e) {
      toast.error('Validation impossible', { description: e.message })
    } finally {
      setBusy(null)
    }
  }

  const reopen = async () => {
    const ok = await confirm({
      title: 'Rouvrir le compte rendu ?',
      message: 'Le rapport redeviendra modifiable et devra être validé à nouveau. Le PDF ne sera plus téléchargeable d’ici là.',
      confirmLabel: 'Rouvrir',
      tone: 'warning',
    })
    if (!ok) return
    setBusy('reopen')
    try {
      const r = await api.rouvrir(id)
      setDetail((d) => ({ ...d, rapport: r, valide: false, statut: 'rapport_genere' }))
      setDraft(pickFields(r))
      toast.success('Compte rendu rouvert')
    } catch (e) {
      toast.error('Réouverture impossible', { description: e.message })
    } finally {
      setBusy(null)
    }
  }

  const downloadPdf = async () => {
    setBusy('pdf')
    try {
      const blob = await api.pdf(id)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `compte-rendu-${detail.case_id || detail.id}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      toast.error('Téléchargement impossible', { description: e.message })
    } finally {
      setBusy(null)
    }
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Supprimer cette consultation ?',
      message: 'L’enregistrement audio, la transcription et le compte rendu seront définitivement supprimés. Cette action est irréversible.',
      confirmLabel: 'Supprimer définitivement',
      tone: 'danger',
    })
    if (!ok) return
    setBusy('delete')
    try {
      await api.deleteConsultation(id)
      toast.success('Consultation supprimée')
      navigate('/consultations', { force: true })
    } catch (e) {
      toast.error('Suppression impossible', { description: e.message })
      setBusy(null)
    }
  }

  const loadAudio = useCallback((signal) => api.audio(id, signal), [id])

  const back = (
    <a
      href="#/consultations"
      className="backlink"
      onClick={(e) => {
        e.preventDefault()
        navigate('/consultations')
      }}
    >
      <ArrowLeft size={15} strokeWidth={1.75} aria-hidden /> Consultations
    </a>
  )

  if (loadState === 'loading') return <ReviewSkeleton />
  if (loadState === 'notfound' || loadState === 'error') {
    return (
      <div className="page">
        {back}
        <section className="glass panel">
          {loadState === 'notfound' ? (
            <EmptyState icon={FileQuestion} title="Consultation introuvable" action={<Button onClick={() => navigate('/consultations')}>Retour à la liste</Button>}>
              Elle a peut-être été supprimée, ou vous n’y avez pas accès.
            </EmptyState>
          ) : (
            <EmptyState
              icon={ServerCrash}
              tone="danger"
              title="Chargement impossible"
              action={
                <Button
                  icon={RefreshCw}
                  onClick={() => {
                    setLoadState('loading')
                    fetchDetail()
                  }}
                >
                  Réessayer
                </Button>
              }
            >
              {loadError}
            </EmptyState>
          )}
        </section>
      </div>
    )
  }

  const c = detail
  const a = age(c.patient?.date_naissance)
  const failed = job?.status === 'failed'

  return (
    <div className="page page--review">
      {back}

      <motion.header className="review-head" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: easeOut } }}>
        <div className="review-head__titles">
          <p className="eyebrow">
            <span className="mono">{c.case_id ? `#${c.case_id}` : `C-${String(c.id).padStart(4, '0')}`}</span> · Consultation du {formatDate(c.date_consultation)}
          </p>
          <h1 className="page__title display">{patientName(c.patient)}</h1>
          <div className="review-head__meta">
            <StatusBadge statut={c.statut} job={job} />
            {rapport ? (
              <Badge tone={rapport.source === 'medecin' ? 'warning' : 'neutral'} dot={false}>
                {SOURCE_LABEL[rapport.source] || rapport.source}
              </Badge>
            ) : null}
            {c.patient?.date_naissance ? <span className="faint">{a != null ? `${a} ans` : ''}</span> : null}
            {rapport?.valide ? (
              <span className="approved-note">
                <ShieldCheck size={14} strokeWidth={1.75} aria-hidden /> Validé le {formatDateTime(rapport.approved_at)}
                {rapport.approved_by ? ` par ${rapport.approved_by.full_name}` : ''}
              </span>
            ) : null}
          </div>
        </div>

        <div className="review-head__actions">
          {rapport?.valide ? (
            <>
              {isAdmin ? (
                <Button icon={LockOpen} onClick={reopen} loading={busy === 'reopen'} disabled={!!busy}>
                  Rouvrir
                </Button>
              ) : null}
              <Button variant="primary" icon={Download} onClick={downloadPdf} loading={busy === 'pdf'} disabled={!!busy}>
                Télécharger le PDF
              </Button>
            </>
          ) : (
            <>
              {rapport ? (
                <>
                  <Button icon={Save} onClick={() => save()} loading={busy === 'save'} disabled={!!busy || !dirty || jobActive} title="Ctrl + S">
                    Enregistrer le brouillon
                  </Button>
                  <Button variant="primary" icon={CheckCircle2} onClick={approve} loading={busy === 'approve'} disabled={!!busy || jobActive}>
                    Valider
                  </Button>
                </>
              ) : null}
              {rapport ? (
                <Button
                  variant="ghost"
                  icon={Download}
                  disabled
                  title="Le rapport doit être validé avant l’export PDF"
                  aria-label="Télécharger le PDF (disponible après validation)"
                />
              ) : null}
            </>
          )}
          <Menu
            align="end"
            items={[
              ...(!rapport?.valide
                ? [{ label: rapport ? 'Régénérer le compte rendu' : 'Lancer la génération', icon: Sparkles, onSelect: generate }]
                : []),
              ...(!rapport?.valide ? [{ separator: true }] : []),
              { label: 'Supprimer la consultation', icon: Trash2, tone: 'danger', onSelect: remove },
            ]}
            trigger={(p) => (
              <button type="button" className="btn btn--secondary btn--md btn--icon" aria-label="Plus d’actions" disabled={!!busy || jobActive} {...p}>
                <MoreHorizontal size={16} strokeWidth={1.75} aria-hidden />
              </button>
            )}
          />
        </div>
      </motion.header>

      <div className="review-grid">
        <aside className="review-side">
          <section className="glass panel" aria-label="Enregistrement audio">
            {c.audio_disponible ? (
              <AudioPlayer load={loadAudio} title="Enregistrement de la consultation" />
            ) : (
              <p className="faint panel__note">Aucun enregistrement audio disponible pour cette consultation.</p>
            )}
          </section>

          <section className="glass panel panel--grow">
            <div className="panel__head">
              <Tabs
                idBase={tabsId}
                label="Informations de la consultation"
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'transcript', label: 'Transcription', icon: FileText },
                  { value: 'dossier', label: 'Dossier', icon: FolderOpen },
                ]}
              />
            </div>
            <TabPanel idBase={tabsId} value={tab} className="panel__scroll">
              {tab === 'transcript' ? <Transcript text={c.transcription} jobActive={jobActive} /> : <DossierInfo c={c} />}
            </TabPanel>
          </section>
        </aside>

        <section className="glass panel report-panel" aria-label="Compte rendu">
          <div className="panel__head panel__head--report">
            <div>
              <h2 className="panel__title display">Compte rendu</h2>
              <p className="faint">
                {rapport?.valide
                  ? 'Version validée, en lecture seule.'
                  : rapport
                    ? 'Relisez chaque section et corrigez si nécessaire.'
                    : 'Six sections structurées, générées à partir de la transcription.'}
              </p>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {jobActive || failed ? (
              <motion.div key="stepper" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
                <JobStepper job={job} />
                {failed ? (
                  <div className="stepper-actions">
                    <Button icon={RefreshCw} onClick={generate} loading={busy === 'generate'}>
                      Relancer le traitement
                    </Button>
                  </div>
                ) : null}
              </motion.div>
            ) : null}
          </AnimatePresence>

          {rapport ? (
            <ReportEditor value={draft} saved={saved} onChange={setDraft} readOnly={readOnly} />
          ) : !jobActive && !failed ? (
            <EmptyState
              icon={Sparkles}
              title="Aucun compte rendu"
              action={
                <Button variant="primary" icon={Sparkles} onClick={generate} loading={busy === 'generate'} disabled={!c.audio_disponible}>
                  Lancer la génération
                </Button>
              }
            >
              {c.audio_disponible
                ? 'Le modèle local transcrit l’enregistrement puis rédige les six sections. Comptez quelques minutes sur ce poste.'
                : 'Un enregistrement audio est nécessaire pour générer le compte rendu.'}
            </EmptyState>
          ) : null}

          <AnimatePresence>
            {dirty && !readOnly ? (
              <motion.div
                className="savebar"
                role="status"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.24, ease: easeOut } }}
                exit={{ opacity: 0, y: 8, transition: { duration: 0.14 } }}
              >
                <span className="savebar__dot" aria-hidden />
                <span className="savebar__text">Modifications non enregistrées</span>
                <Button size="sm" variant="ghost" onClick={() => setDraft(saved)} disabled={!!busy}>
                  Annuler
                </Button>
                <Button size="sm" variant="primary" icon={Save} onClick={() => save()} loading={busy === 'save'} disabled={!!busy}>
                  Enregistrer
                </Button>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </section>
      </div>
    </div>
  )
}
