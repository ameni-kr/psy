import { Badge } from '../../components/ui/Badge'
import { STATUTS, isJobActive } from '../../lib/constants'

export function StatusBadge({ statut, job }) {
  if (isJobActive(job)) {
    const label = job.status === 'queued' ? "En file d'attente" : STATUTS[job.step]?.label || 'Traitement'
    return (
      <Badge tone={job.status === 'queued' ? 'info' : 'progress'} pulse>
        {label}
      </Badge>
    )
  }
  const s = STATUTS[statut] || { label: statut || 'Inconnu', tone: 'neutral' }
  return <Badge tone={s.tone}>{s.label}</Badge>
}
