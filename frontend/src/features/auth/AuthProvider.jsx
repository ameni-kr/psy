import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, onUnauthorized, tokenStore } from '../../api'
import { AuthContext } from './auth-context'
import { useToast } from '../../components/ui/toast-context'

export function AuthProvider({ children }) {
  const toast = useToast()
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => (tokenStore.get() ? 'checking' : 'anonymous'))

  const logout = useCallback(() => {
    tokenStore.clear()
    setUser(null)
    setStatus('anonymous')
  }, [])

  // Session existante (sessionStorage) : on vérifie le jeton.
  useEffect(() => {
    if (!tokenStore.get()) return
    let alive = true
    api
      .me()
      .then((u) => {
        if (!alive) return
        setUser(u)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!alive) return
        tokenStore.clear()
        setStatus('anonymous')
      })
    return () => {
      alive = false
    }
  }, [])

  // Tout 401 hors connexion : retour à l'écran de connexion.
  useEffect(
    () =>
      onUnauthorized(() => {
        if (!tokenStore.get()) return
        logout()
        toast.info('Session expirée', { description: 'Reconnectez-vous pour continuer.' })
      }),
    [logout, toast],
  )

  const login = useCallback(async (email, password) => {
    const res = await api.login(email, password)
    tokenStore.set(res.access_token)
    setUser(res.user)
    setStatus('authenticated')
    return res.user
  }, [])

  const value = useMemo(
    () => ({ user, status, login, logout, isAdmin: user?.role === 'admin', setUser }),
    [user, status, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
