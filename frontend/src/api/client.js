// Client HTTP minimal (fetch + XMLHttpRequest pour la progression d'upload).
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '')

const TOKEN_KEY = 'anamnese.token'
let token = null
try {
  token = sessionStorage.getItem(TOKEN_KEY)
} catch {
  token = null
}

export const tokenStore = {
  get: () => token,
  set(value) {
    token = value
    try {
      sessionStorage.setItem(TOKEN_KEY, value)
    } catch {
      /* stockage indisponible : le jeton reste en mémoire */
    }
  },
  clear() {
    token = null
    try {
      sessionStorage.removeItem(TOKEN_KEY)
    } catch {
      /* ignore */
    }
  },
}

let unauthorizedHandler = null
/** Appelé à chaque 401 (hors connexion) : l'application déconnecte l'utilisateur. */
export function onUnauthorized(fn) {
  unauthorizedHandler = fn
  return () => {
    if (unauthorizedHandler === fn) unauthorizedHandler = null
  }
}

export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

const NETWORK_MESSAGE = "Impossible de joindre le serveur. Vérifiez que l'API est démarrée."

function messageFromPayload(payload, status) {
  const detail = payload && payload.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length) {
    return detail.map((d) => d.msg || String(d)).join(' · ')
  }
  if (status === 413) return 'Fichier trop volumineux.'
  if (status >= 500) return 'Erreur interne du serveur.'
  return `Erreur ${status}`
}

function buildUrl(path, query) {
  const url = new URL(API_URL + path)
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
    }
  }
  return url.toString()
}

function handleUnauthorized(status, skipAuthHandler) {
  if (status === 401 && !skipAuthHandler && unauthorizedHandler) unauthorizedHandler()
}

/**
 * Requête JSON. `as` : 'json' (défaut) | 'blob' | 'none'.
 */
export async function request(path, { method = 'GET', body, query, signal, as = 'json', skipAuthHandler = false } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  let payload
  if (body instanceof FormData) payload = body
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(buildUrl(path, query), { method, headers, body: payload, signal })
  } catch (err) {
    if (err && err.name === 'AbortError') throw err
    throw new ApiError(0, NETWORK_MESSAGE)
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null)
    handleUnauthorized(res.status, skipAuthHandler)
    throw new ApiError(res.status, messageFromPayload(data, res.status), data)
  }

  if (as === 'blob') return res.blob()
  if (as === 'none' || res.status === 204) return null
  const text = await res.text()
  return text ? JSON.parse(text) : null
}

/**
 * Upload multipart avec progression (fetch ne fournit pas la progression d'envoi).
 * Retourne { promise, abort }.
 */
export function upload(path, formData, { query, onProgress } = {}) {
  const xhr = new XMLHttpRequest()
  const promise = new Promise((resolve, reject) => {
    xhr.open('POST', buildUrl(path, query))
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.responseType = 'text'
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      let data
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : null
      } catch {
        data = null
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data)
      else {
        handleUnauthorized(xhr.status, false)
        reject(new ApiError(xhr.status, messageFromPayload(data, xhr.status), data))
      }
    }
    xhr.onerror = () => reject(new ApiError(0, NETWORK_MESSAGE))
    xhr.onabort = () => reject(new ApiError(-1, 'Envoi annulé.'))
    xhr.send(formData)
  })
  return { promise, abort: () => xhr.abort() }
}
