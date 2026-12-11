import { createContext, useContext } from 'react'

export const ConfirmContext = createContext(null)

/** confirm({ title, message, confirmLabel, cancelLabel, tone }) => Promise<boolean> */
export function useConfirm() {
  return useContext(ConfirmContext)
}
