// Routage minimal par hash, avec garde « modifications non enregistrées ».
import { useSyncExternalStore } from 'react'

const listeners = new Set()
let current = readHash()
let guard = null // () => boolean : true si des modifications seraient perdues
let prompt = null // (proceed, cancel?) => void : affiche une confirmation
let restoring = false

function readHash() {
  const raw = window.location.hash.replace(/^#/, '') || '/consultations'
  return raw.startsWith('/') ? raw : `/${raw}`
}

function emit() {
  listeners.forEach((l) => l())
}

window.addEventListener('hashchange', () => {
  const next = readHash()
  if (restoring) {
    restoring = false
    return
  }
  if (next === current) return
  if (guard && guard()) {
    // Navigation via le bouton « précédent » : on revient en arrière puis on demande.
    restoring = true
    window.location.hash = current
    const proceed = () => {
      guard = null
      current = next
      window.location.hash = next
      emit()
    }
    if (prompt) prompt(proceed)
    return
  }
  current = next
  emit()
})

export function navigate(path, { force = false } = {}) {
  if (path === current) return
  const go = () => {
    if (force) guard = null
    current = path
    if (readHash() !== path) {
      restoring = true
      window.location.hash = path
    }
    emit()
  }
  if (!force && guard && guard()) {
    if (prompt) prompt(() => {
      guard = null
      go()
    })
    return
  }
  go()
}

/** Résout true si l'on peut quitter l'écran (aucune modification ou confirmation donnée). */
export function confirmLeave() {
  return new Promise((resolve) => {
    if (!guard || !guard() || !prompt) return resolve(true)
    prompt(
      () => {
        guard = null
        resolve(true)
      },
      () => resolve(false),
    )
  })
}

export function setNavigationGuard(fn) {
  guard = fn
  return () => {
    if (guard === fn) guard = null
  }
}

export function setNavigationPrompt(fn) {
  prompt = fn
  return () => {
    if (prompt === fn) prompt = null
  }
}

function subscribe(l) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function parseRoute(path) {
  const parts = path.split('?')[0].split('/').filter(Boolean)
  if (parts[0] === 'consultations' && parts[1]) return { name: 'review', id: parts[1] }
  if (parts[0] === 'utilisateurs') return { name: 'users' }
  if (parts[0] === 'audit') return { name: 'audit' }
  return { name: 'consultations' }
}

export function usePath() {
  return useSyncExternalStore(subscribe, () => current)
}
