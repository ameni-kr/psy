import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

/** { user, status: 'checking'|'anonymous'|'authenticated', login, logout, isAdmin, refresh } */
export function useAuth() {
  return useContext(AuthContext)
}
