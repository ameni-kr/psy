const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
const longDateFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** Parse une date ISO ; « AAAA-MM-JJ » est interprété en heure locale. */
export function parseDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

export const formatDate = (v) => {
  const d = parseDate(v)
  return d ? dateFmt.format(d) : '—'
}
export const formatLongDate = (v) => {
  const d = parseDate(v)
  return d ? longDateFmt.format(d) : '—'
}
export const formatDateTime = (v) => {
  const d = parseDate(v)
  return d ? dateTimeFmt.format(d) : '—'
}

export function toISODate(d) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function age(birth) {
  const b = parseDate(birth)
  if (!b) return null
  const now = new Date()
  let a = now.getFullYear() - b.getFullYear()
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) a--
  return a >= 0 ? a : null
}

export function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const s = Math.floor(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

export function formatBytes(n) {
  if (!Number.isFinite(n)) return ''
  if (n < 1024) return `${n} o`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} Ko`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1).replace('.', ',')} Mo`
  return `${(n / 1024 ** 3).toFixed(2).replace('.', ',')} Go`
}

export function patientName(p) {
  if (!p) return 'Patient inconnu'
  const full = [p.prenom, p.nom ? p.nom.toUpperCase() : null].filter(Boolean).join(' ')
  return full || 'Patient sans nom'
}

export function initials(name) {
  return (name || '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('')
}
