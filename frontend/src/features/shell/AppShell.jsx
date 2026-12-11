import { useState } from 'react'
import { motion } from 'motion/react'
import { ChevronsUpDown, FileText, KeyRound, LogOut, ScrollText, Users } from 'lucide-react'
import { useAuth } from '../auth/auth-context'
import { ChangePasswordModal } from '../auth/ChangePasswordModal'
import { Menu } from '../../components/ui/Menu'
import { BrandMark } from './BrandMark'
import { HealthIndicator } from './HealthIndicator'
import { confirmLeave, navigate } from '../../lib/router'
import { initials } from '../../lib/format'

const NAV = [
  { key: 'consultations', label: 'Consultations', icon: FileText, path: '/consultations' },
  { key: 'users', label: 'Utilisateurs', icon: Users, path: '/utilisateurs', admin: true },
  { key: 'audit', label: "Journal d'audit", icon: ScrollText, path: '/audit', admin: true },
]

export function AppShell({ active, children }) {
  const { user, logout, isAdmin } = useAuth()
  const [pwOpen, setPwOpen] = useState(false)
  const items = NAV.filter((n) => !n.admin || isAdmin)
  const current = active === 'review' ? 'consultations' : active

  const signOut = async () => {
    if (!(await confirmLeave())) return
    navigate('/consultations', { force: true })
    logout()
  }

  return (
    <div className="shell">
      <aside className="shell__side">
        <div className="shell__brand">
          <BrandMark size={30} withName />
        </div>

        <nav className="shell__nav" aria-label="Navigation principale">
          {items.map((n) => {
            const isActive = current === n.key
            return (
              <a
                key={n.key}
                href={`#${n.path}`}
                className={`navlink ${isActive ? 'is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  navigate(n.path)
                }}
              >
                {isActive ? <motion.span layoutId="nav-pill" className="navlink__pill" transition={{ type: 'spring', bounce: 0.12, duration: 0.45 }} /> : null}
                <n.icon size={17} strokeWidth={1.6} aria-hidden className="navlink__icon" />
                <span className="navlink__label">{n.label}</span>
              </a>
            )
          })}
        </nav>

        <div className="shell__bottom">
          <HealthIndicator />
          <Menu
            align="start"
            placement="top"
            header={
              <div className="usermenu__head">
                <p className="usermenu__name">{user?.full_name || user?.email}</p>
                <p className="usermenu__email faint">{user?.email}</p>
              </div>
            }
            items={[
              { label: 'Changer le mot de passe', icon: KeyRound, onSelect: () => setPwOpen(true) },
              { separator: true },
              { label: 'Se déconnecter', icon: LogOut, tone: 'danger', onSelect: signOut },
            ]}
            trigger={(p) => (
              <button type="button" className="usercard" {...p} aria-label={`Compte : ${user?.full_name || user?.email}`}>
                <span className="avatar" aria-hidden>
                  {initials(user?.full_name || user?.email)}
                </span>
                <span className="usercard__text">
                  <span className="usercard__name">{user?.full_name || user?.email}</span>
                  <span className="usercard__role">{user?.role === 'admin' ? 'Administrateur·rice' : 'Clinicien·ne'}</span>
                </span>
                <ChevronsUpDown size={15} strokeWidth={1.6} aria-hidden className="faint" />
              </button>
            )}
          />
        </div>
      </aside>

      <main className="shell__main" id="contenu">
        {children}
      </main>

      <ChangePasswordModal open={pwOpen} onClose={() => setPwOpen(false)} />
    </div>
  )
}
