export const REPORT_FIELDS = [
  { key: 'motif', label: 'Motif de consultation', hint: 'Raison de la venue, plainte principale.' },
  { key: 'symptomes', label: 'Symptômes', hint: 'Signes rapportés et observés.' },
  { key: 'etat_emotionnel', label: 'État émotionnel', hint: 'Humeur, affects, contact.' },
  { key: 'evaluation', label: 'Évaluation clinique', hint: 'Synthèse, hypothèses, risque.' },
  { key: 'prescription', label: 'Prescription', hint: 'Traitements, posologies, ajustements.' },
  { key: 'plan_suivi', label: 'Plan de suivi', hint: 'Prochain rendez-vous, orientations.' },
]

export const EMPTY_REPORT = Object.fromEntries(REPORT_FIELDS.map((f) => [f.key, '']))

export const STATUTS = {
  en_attente: { label: 'En attente', tone: 'neutral' },
  en_file: { label: "En file d'attente", tone: 'info' },
  normalisation: { label: 'Normalisation', tone: 'progress' },
  transcription: { label: 'Transcription', tone: 'progress' },
  generation: { label: 'Génération', tone: 'progress' },
  rapport_genere: { label: 'À relire', tone: 'accent' },
  valide: { label: 'Validé', tone: 'success' },
  echec: { label: 'Échec', tone: 'danger' },
}

export const STATUT_OPTIONS = [
  { value: '', label: 'Tous les statuts' },
  ...Object.entries(STATUTS).map(([value, s]) => ({ value, label: s.label })),
]

export const JOB_STEPS = [
  { key: 'normalisation', label: 'Normalisation', detail: 'Conversion audio 16 kHz mono' },
  { key: 'transcription', label: 'Transcription', detail: 'Faster-Whisper, local' },
  { key: 'generation', label: 'Génération', detail: 'Rédaction du compte rendu' },
]

export const isJobActive = (job) => !!job && (job.status === 'queued' || job.status === 'processing')

export const ROLES = [
  { value: 'clinician', label: 'Clinicien·ne' },
  { value: 'admin', label: 'Administrateur·rice' },
]

export const AUDIO_EXTENSIONS = ['wav', 'mp3', 'm4a', 'ogg', 'webm', 'flac']
export const MAX_UPLOAD_MB = 200
