import { useId } from 'react'
import { REPORT_FIELDS } from '../../lib/constants'
import { TextArea } from '../../components/ui/Field'

/** Éditeur des 6 sections du compte rendu. Contrôlé : `value` = brouillon, `saved` = dernière version serveur. */
export function ReportEditor({ value, saved, onChange, readOnly }) {
  const id = useId()
  return (
    <div className={`report ${readOnly ? 'is-readonly' : ''}`}>
      {REPORT_FIELDS.map((f, i) => {
        const changed = !readOnly && saved && (value[f.key] || '') !== (saved[f.key] || '')
        const fieldId = `${id}-${f.key}`
        return (
          <section key={f.key} className="report__section">
            <div className="report__label-row">
              <span className="report__index mono" aria-hidden>
                {String(i + 1).padStart(2, '0')}
              </span>
              <label htmlFor={fieldId} className="report__label">
                {f.label}
              </label>
              {changed ? (
                <span className="report__changed" title="Modifié, non enregistré">
                  <span className="sr-only">Modifié, non enregistré</span>
                </span>
              ) : null}
              {!readOnly ? <span className="report__hint">{f.hint}</span> : null}
            </div>
            <TextArea
              id={fieldId}
              value={value[f.key] || ''}
              readOnly={readOnly}
              minRows={readOnly ? 1 : 3}
              placeholder={readOnly ? 'Non renseigné.' : 'À compléter…'}
              onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
              spellCheck
              lang="fr"
            />
          </section>
        )
      })}
    </div>
  )
}
