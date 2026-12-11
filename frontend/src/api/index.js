import { request, upload } from './client'

export { ApiError, API_URL, onUnauthorized, tokenStore } from './client'

const id = (v) => encodeURIComponent(v)

export const api = {
  // Authentification
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: { email, password }, skipAuthHandler: true }),
  me: () => request('/auth/me'),
  changePassword: (current_password, new_password) =>
    request('/auth/change-password', { method: 'POST', body: { current_password, new_password }, as: 'none' }),

  // Santé (sans authentification)
  health: (signal) => request('/health', { signal, skipAuthHandler: true }),

  // Consultations
  listConsultations: ({ statut, q } = {}, signal) => request('/consultations', { query: { statut, q }, signal }),
  getConsultation: (cid, signal) => request(`/consultations/${id(cid)}`, { signal }),
  createConsultation: (formData, onProgress) => upload('/consultations', formData, { onProgress }),
  generer: (cid, force = false) =>
    request(`/consultations/${id(cid)}/generer`, { method: 'POST', query: { force: force ? 'true' : 'false' } }),
  job: (cid, signal) => request(`/consultations/${id(cid)}/job`, { signal }),
  saveRapport: (cid, fields) => request(`/consultations/${id(cid)}/rapport`, { method: 'PUT', body: fields }),
  valider: (cid) => request(`/consultations/${id(cid)}/valider`, { method: 'POST' }),
  rouvrir: (cid) => request(`/consultations/${id(cid)}/rouvrir`, { method: 'POST' }),
  pdf: (cid) => request(`/consultations/${id(cid)}/pdf`, { as: 'blob' }),
  audio: (cid, signal) => request(`/consultations/${id(cid)}/audio`, { as: 'blob', signal }),
  deleteConsultation: (cid) => request(`/consultations/${id(cid)}`, { method: 'DELETE', as: 'none' }),

  // Administration
  listUsers: () => request('/users'),
  createUser: (payload) => request('/users', { method: 'POST', body: payload }),
  updateUser: (uid, patch) => request(`/users/${id(uid)}`, { method: 'PATCH', body: patch }),
  audit: ({ limit = 50, offset = 0 } = {}, signal) => request('/audit', { query: { limit, offset }, signal }),
}
