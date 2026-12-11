import { createContext, useContext } from 'react'

export const ToastContext = createContext(null)

/** const toast = useToast(); toast.success('…'); toast.error('…', { description }) */
export function useToast() {
  return useContext(ToastContext)
}
