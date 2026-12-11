import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, RefreshCw, ScrollText, ServerCrash } from 'lucide-react'
import { api } from '../../api'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Skeleton'
import { EmptyState } from '../../components/ui/EmptyState'
import { formatDateTime } from '../../lib/format'

const PAGE = 50

const ACTION_TONE = (action = '') => {
  if (/delete|suppr|fail|echec|lock/i.test(action)) return 'danger'
  if (/login|auth/i.test(action)) return 'info'
  if (/valid|approve|create/i.test(action)) return 'success'
  return 'neutral'
}

export function AuditPage() {
  const [offset, setOffset] = useState(0)
  const [tick, setTick] = useState(0)
  const [result, setResult] = useState({ key: null, rows: [], error: null })
  const key = `${offset}|${tick}`

  useEffect(() => {
    const ctrl = new AbortController()
    api
      .audit({ limit: PAGE, offset }, ctrl.signal)
      .then((data) => setResult({ key, rows: Array.isArray(data) ? data : [], error: null }))
      .catch((e) => {
        if (e.name !== 'AbortError') setResult({ key, rows: [], error: e.message })
      })
    return () => ctrl.abort()
  }, [key, offset])

  const state = result.key !== key ? 'loading' : result.error ? 'error' : 'ready'
  const rows = result.rows
  const error = result.error
  const load = () => setTick((t) => t + 1)

  const page = Math.floor(offset / PAGE) + 1
  const hasNext = rows.length === PAGE

  return (
    <div className="page">
      <header className="page__head">
        <div className="page__titles">
          <p className="eyebrow">Administration</p>
          <h1 className="page__title display">Journal d’audit</h1>
          <p className="page__sub">Connexions, accès aux enregistrements, modifications, validations et exports.</p>
        </div>
        <Button icon={RefreshCw} onClick={() => load()}>
          Actualiser
        </Button>
      </header>

      <section className="glass list-card" aria-busy={state === 'loading'}>
        {state === 'error' ? (
          <EmptyState icon={ServerCrash} tone="danger" title="Journal indisponible" action={<Button icon={RefreshCw} onClick={() => load()}>Réessayer</Button>}>
            {error}
          </EmptyState>
        ) : state === 'ready' && rows.length === 0 ? (
          <EmptyState icon={ScrollText} title={offset ? 'Fin du journal' : 'Journal vide'}>
            {offset ? 'Aucune entrée plus ancienne.' : 'Les actions apparaîtront ici dès qu’elles auront lieu.'}
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table className="table table--dense">
              <caption className="sr-only">Journal d’audit, page {page}</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Utilisateur</th>
                  <th scope="col">Action</th>
                  <th scope="col">Objet</th>
                  <th scope="col" className="hide-sm">Détail</th>
                  <th scope="col" className="hide-sm">IP</th>
                </tr>
              </thead>
              <tbody>
                {state === 'loading'
                  ? Array.from({ length: 10 }, (_, i) => (
                      <tr key={i} aria-hidden>
                        {[110, 150, 90, 80, 200, 80].map((w, j) => (
                          <td key={j} className={j > 3 ? 'hide-sm' : ''}>
                            <Skeleton width={w} height={11} />
                          </td>
                        ))}
                      </tr>
                    ))
                  : rows.map((r) => (
                      <tr key={r.id}>
                        <td className="mono nowrap faint">{formatDateTime(r.created_at)}</td>
                        <td className="nowrap">{r.user_email || <span className="faint">système</span>}</td>
                        <td>
                          <span className={`chip chip--${ACTION_TONE(r.action)} mono`}>{r.action}</span>
                        </td>
                        <td className="nowrap">
                          {r.entity}
                          {r.entity_id != null ? <span className="faint mono"> #{r.entity_id}</span> : null}
                        </td>
                        <td className="hide-sm audit__detail" title={r.detail || undefined}>
                          {r.detail || <span className="faint">—</span>}
                        </td>
                        <td className="hide-sm mono faint nowrap">{r.ip || '—'}</td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        )}

        <nav className="pager" aria-label="Pagination du journal">
          <span className="faint">
            Page <span className="mono">{page}</span>
            {state === 'ready' && rows.length ? (
              <>
                {' '}
                · entrées <span className="mono">{offset + 1}</span>–<span className="mono">{offset + rows.length}</span>
              </>
            ) : null}
          </span>
          <div className="pager__btns">
            <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={offset === 0 || state === 'loading'} onClick={() => setOffset((o) => Math.max(0, o - PAGE))}>
              Plus récentes
            </Button>
            <Button size="sm" variant="secondary" iconRight={ChevronRight} disabled={!hasNext || state === 'loading'} onClick={() => setOffset((o) => o + PAGE)}>
              Plus anciennes
            </Button>
          </div>
        </nav>
      </section>
    </div>
  )
}
