import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AudioLines, FileAudio, UploadCloud, X } from 'lucide-react'
import { formatBytes } from '../../lib/format'
import { Progress } from './Progress'
import { easeOut } from '../../lib/motion'

/**
 * Zone de dépôt de fichier. Valide extension + taille, n'utilise jamais l'input natif visible.
 */
export function Dropzone({ file, onFile, accept = [], maxMB, progress, disabled, error, onError, id, ...aria }) {
  const inputRef = useRef(null)
  const [over, setOver] = useState(false)
  const depth = useRef(0)

  const validate = (f) => {
    const ext = f.name.split('.').pop()?.toLowerCase()
    if (accept.length && !accept.includes(ext)) {
      return `Format non pris en charge (.${ext || '?'}). Formats acceptés : ${accept.join(', ')}.`
    }
    if (maxMB && f.size > maxMB * 1024 * 1024) return `Fichier trop volumineux (${formatBytes(f.size)}). Maximum : ${maxMB} Mo.`
    return null
  }

  const take = (files) => {
    const f = files && files[0]
    if (!f) return
    const err = validate(f)
    if (err) onError?.(err)
    else onFile(f)
  }

  const open = () => !disabled && inputRef.current?.click()

  if (file) {
    const uploading = progress != null
    return (
      <motion.div className="dropfile" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.24, ease: easeOut } }}>
        <span className="dropfile__icon" aria-hidden>
          <FileAudio size={18} strokeWidth={1.6} />
        </span>
        <div className="dropfile__meta">
          <p className="dropfile__name" title={file.name}>
            {file.name}
          </p>
          <p className="dropfile__size mono">
            {formatBytes(file.size)}
            {uploading ? ` · ${progress < 100 ? `envoi ${progress} %` : 'traitement…'}` : ''}
          </p>
          {uploading ? <Progress value={progress} size="sm" label="Progression de l'envoi" /> : null}
        </div>
        {!uploading && !disabled ? (
          <button type="button" className="icon-btn" onClick={() => onFile(null)} aria-label={`Retirer ${file.name}`}>
            <X size={16} strokeWidth={1.75} />
          </button>
        ) : null}
      </motion.div>
    )
  }

  return (
    <div
      id={id}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      className={`dropzone ${over ? 'is-over' : ''} ${error ? 'is-error' : ''}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          open()
        }
      }}
      onDragEnter={(e) => {
        e.preventDefault()
        depth.current++
        setOver(true)
      }}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1)
        if (!depth.current) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        depth.current = 0
        setOver(false)
        if (!disabled) take(e.dataTransfer.files)
      }}
      {...aria}
    >
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        accept={accept.map((a) => `.${a}`).join(',')}
        onChange={(e) => {
          take(e.target.files)
          e.target.value = ''
        }}
      />
      <span className="dropzone__orb" aria-hidden>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={over ? 'over' : 'idle'} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.15 }}>
            {over ? <AudioLines size={22} strokeWidth={1.5} /> : <UploadCloud size={22} strokeWidth={1.5} />}
          </motion.span>
        </AnimatePresence>
      </span>
      <p className="dropzone__title">{over ? 'Relâchez pour ajouter l’enregistrement' : 'Déposez l’enregistrement audio'}</p>
      <p className="dropzone__hint">
        ou <span className="dropzone__link">parcourez vos fichiers</span> · {accept.join(', ').toUpperCase()}
        {maxMB ? ` · ${maxMB} Mo max.` : ''}
      </p>
    </div>
  )
}
