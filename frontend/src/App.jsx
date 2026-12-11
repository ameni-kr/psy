import { useEffect } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ShieldOff } from 'lucide-react'
import { useAuth } from './features/auth/auth-context'
import { LoginScreen } from './features/auth/LoginScreen'
import { AppShell } from './features/shell/AppShell'
import { ConsultationsPage } from './features/consultations/ConsultationsPage'
import { ReviewScreen } from './features/consultations/ReviewScreen'
import { UsersPage } from './features/admin/UsersPage'
import { AuditPage } from './features/admin/AuditPage'
import { BrandMark } from './features/shell/BrandMark'
import { EmptyState } from './components/ui/EmptyState'
import { Button } from './components/ui/Button'
import { Spinner } from './components/ui/Spinner'
import { useConfirm } from './components/ui/confirm-context'
import { navigate, parseRoute, setNavigationPrompt, usePath } from './lib/router'
import { easeOut } from './lib/motion'

function Forbidden() {
  return (
    <div className="page">
      <section className="glass panel">
        <EmptyState icon={ShieldOff} title="Accès réservé aux administrateurs" action={<Button onClick={() => navigate('/consultations')}>Retour aux consultations</Button>}>
          Votre compte ne dispose pas des droits nécessaires pour cette page.
        </EmptyState>
      </section>
    </div>
  )
}

export default function App() {
  const { status, isAdmin } = useAuth()
  const confirm = useConfirm()
  const path = usePath()
  const route = parseRoute(path)

  // Confirmation partagée pour la garde « modifications non enregistrées ».
  useEffect(
    () =>
      setNavigationPrompt(async (proceed, cancel) => {
        const ok = await confirm({
          title: 'Quitter sans enregistrer ?',
          message: 'Le compte rendu contient des modifications non enregistrées. Elles seront perdues.',
          confirmLabel: 'Quitter sans enregistrer',
          cancelLabel: 'Continuer l’édition',
          tone: 'warning',
        })
        if (ok) proceed()
        else cancel?.()
      }),
    [confirm],
  )

  useEffect(() => {
    const titles = { consultations: 'Consultations', review: 'Relecture', users: 'Utilisateurs', audit: "Journal d'audit" }
    document.title = status === 'authenticated' ? `${titles[route.name]} · Anamnèse` : 'Connexion · Anamnèse'
  }, [route.name, status])

  if (status === 'checking') {
    return (
      <div className="boot" role="status" aria-label="Chargement de la session">
        <BrandMark size={40} />
        <Spinner size={18} />
      </div>
    )
  }

  if (status !== 'authenticated') return <LoginScreen />

  let page
  if ((route.name === 'users' || route.name === 'audit') && !isAdmin) page = <Forbidden />
  else if (route.name === 'review') page = <ReviewScreen key={route.id} id={route.id} />
  else if (route.name === 'users') page = <UsersPage />
  else if (route.name === 'audit') page = <AuditPage />
  else page = <ConsultationsPage />

  return (
    <AppShell active={route.name}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={route.name === 'review' ? `review-${route.id}` : route.name}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: easeOut } }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
        >
          {page}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  )
}
