import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, FileAudio, Filter, Plus, RefreshCw, Search, ServerCrash, SearchX } from 'lucide-react'
import { api } from '../../api'
import { Button } from '../../components/ui/Button'
import { TextInput } from '../../components/ui/Field'
import { Select } from '../../components/ui/Select'
import { Skeleton } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'
import { Progress } from '../../components/ui/Progress'
import { StatusBadge } from './StatusBadge'
import { NewConsultationModal } from './NewConsultationModal'
import { useDebounced, useInterval } from '../../lib/hooks'
import { STATUT_OPTIONS, STATUTS, isJobActive } from '../../lib/constants'
import { age, formatDate, initials, patientName } from '../../lib/format'
import { navigate } from '../../lib/router'
import { easeOut } from '../../lib/motion'

function RowSkeleton() {
  return (
    <li className="crow crow--skeleton" aria-hidden>
      <Skeleton width={38} height={38} radius={12} />
      <div className="crow__who">
        <Skeleton width="55%" height={13} />
        <Skeleton width="35%" height={10} />
      </div>
      <Skeleton width={70} height={12} className="crow__hide-sm" />
      <Skeleton width={90} height={12} className="crow__hide-sm" />
      <Skeleton width={96} height={24} radius={999} />
    </li>
  )
}

function ConsultationRow({ c, index }) {
  const active = isJobActive(c.job)
  const name = patientName(c.patient)
  const a = age(c.patient?.date_naissance)
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: easeOut, delay: Math.min(index, 10) * 0.035 } }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
    >
      <a
        href={`#/consultations/${c.id}`}
        className="crow"
        onClick={(e) => {
          e.preventDefault()
          navigate(`/consultations/${c.id}`)
        }}
      >
        <span className="crow__avatar" aria-hidden>
          {initials(`${c.patient?.prenom || ''} ${c.patient?.nom || ''}`.trim() || '?')}
        </span>
        <span className="crow__who">
          <span className="crow__name">{name}</span>
          <span className="crow__meta">
            {c.patient?.date_naissance ? `Né·e le ${formatDate(c.patient.date_naissance)}${a != null ? ` · ${a} ans` : ''}` : 'Date de naissance non renseignée'}
          </span>
        </span>
        <span className="crow__case mono crow__hide-sm" title="Identifiant du dossier">
          {c.case_id ? `#${c.case_id}` : `C-${String(c.id).padStart(4, '0')}`}
        </span>
        <span className="crow__date crow__hide-sm">{formatDate(c.date_consultation || c.created_at)}</span>
        <span className="crow__status">
          <StatusBadge statut={c.statut} job={c.job} />
          {active && c.job.status === 'processing' ? <Progress value={c.job.progress} size="sm" label={`Progression ${name}`} /> : null}
        </span>
        <ChevronRight size={16} strokeWidth={1.6} className="crow__chev" aria-hidden />
      </a>
    </motion.li>
  )
}

export function ConsultationsPage() {
  const [query, setQuery] = useState('')
  const [statut, setStatut] = useState('')
  const [tick, setTick] = useState(0)
  const [result, setResult] = useState({ key: null, items: [], error: null })
  const [modalOpen, setModalOpen] = useState(false)
  const q = useDebounced(query.trim(), 300)
  const key = `${statut}|${q}|${tick}`
  const keyRef = useRef(key)

  useEffect(() => {
    keyRef.current = key
    const ctrl = new AbortController()
    api
      .listConsultations({ statut, q }, ctrl.signal)
      .then((data) => setResult({ key, items: Array.isArray(data) ? data : [], error: null }))
      .catch((e) => {
        if (e.name !== 'AbortError') setResult({ key, items: [], error: e.message })
      })
    return () => ctrl.abort()
  }, [key, statut, q])

  const state = result.key !== key ? 'loading' : result.error ? 'error' : 'ready'
  const items = result.items
  const error = result.error
  const load = () => setTick((t) => t + 1)

  // Rafraîchissement silencieux tant qu'un traitement est en cours.
  const anyActive = state === 'ready' && items.some((c) => isJobActive(c.job))
  useInterval(() => {
    const k = keyRef.current
    api
      .listConsultations({ statut, q })
      .then((data) => {
        if (keyRef.current === k) setResult({ key: k, items: Array.isArray(data) ? data : [], error: null })
      })
      .catch(() => {})
  }, anyActive ? 3000 : null)

  const filtered = !!(q || statut)
  const toReview = items.filter((c) => c.statut === 'rapport_genere').length
  const running = items.filter((c) => isJobActive(c.job)).length

  return (
    <div className="page">
      <header className="page__head">
        <div className="page__titles">
          <p className="eyebrow">Tableau de bord</p>
          <h1 className="page__title display">Consultations</h1>
          {state === 'ready' ? (
            <p className="page__sub">
              {items.length} consultation{items.length > 1 ? 's' : ''}
              {filtered ? ' correspondant aux filtres' : ''}
              {toReview ? ` · ${toReview} à relire` : ''}
              {running ? ` · ${running} en traitement` : ''}
            </p>
          ) : (
            <p className="page__sub">&nbsp;</p>
          )}
        </div>
        <Button variant="primary" icon={Plus} onClick={() => setModalOpen(true)}>
          Nouvelle consultation
        </Button>
      </header>

      <div className="toolbar">
        <TextInput
          className="toolbar__search"
          icon={Search}
          type="search"
          placeholder="Rechercher un patient ou un dossier…"
          aria-label="Rechercher"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select className="toolbar__filter" icon={Filter} value={statut} onChange={setStatut} options={STATUT_OPTIONS} aria-label="Filtrer par statut" />
        <Button variant="ghost" icon={RefreshCw} onClick={() => load()} aria-label="Actualiser la liste" title="Actualiser" />
      </div>

      <section className="glass list-card" aria-busy={state === 'loading'} aria-label="Liste des consultations">
        {state === 'loading' ? (
          <ul className="clist">
            {Array.from({ length: 6 }, (_, i) => (
              <RowSkeleton key={i} />
            ))}
          </ul>
        ) : state === 'error' ? (
          <EmptyState
            icon={ServerCrash}
            tone="danger"
            title="Liste indisponible"
            action={
              <Button icon={RefreshCw} onClick={() => load()}>
                Réessayer
              </Button>
            }
          >
            {error}
          </EmptyState>
        ) : items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={SearchX}
              title="Aucun résultat"
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery('')
                    setStatut('')
                  }}
                >
                  Effacer les filtres
                </Button>
              }
            >
              Aucune consultation {statut ? `au statut « ${STATUTS[statut]?.label} »` : ''} {q ? `pour « ${q} »` : ''}.
            </EmptyState>
          ) : (
            <EmptyState
              icon={FileAudio}
              title="Aucune consultation pour l’instant"
              action={
                <Button variant="primary" icon={Plus} onClick={() => setModalOpen(true)}>
                  Nouvelle consultation
                </Button>
              }
            >
              Déposez l’enregistrement d’une consultation : il sera transcrit puis résumé en compte rendu, sur ce poste.
            </EmptyState>
          )
        ) : (
          <>
            <div className="clist__head" aria-hidden>
              <span />
              <span>Patient</span>
              <span className="crow__hide-sm">Dossier</span>
              <span className="crow__hide-sm">Consultation</span>
              <span>Statut</span>
              <span />
            </div>
            <ul className="clist">
              <AnimatePresence initial={true}>
                {items.map((c, i) => (
                  <ConsultationRow key={c.id} c={c} index={i} />
                ))}
              </AnimatePresence>
            </ul>
          </>
        )}
      </section>

      <NewConsultationModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={(c) => {
          setModalOpen(false)
          navigate(`/consultations/${c.id}`)
        }}
      />
    </div>
  )
}
