import { getAuthToken } from '../../../shared/utils/storage'

const gatewayBase = (import.meta.env.VITE_GATEWAY_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '')
const apiBase = gatewayBase.endsWith('/v1') ? gatewayBase.slice(0, -3) : gatewayBase
const profilesBase = `${apiBase}/users`

const requestCache = new Map()
const inFlightRequests = new Map()

async function parseJson(response, fallback) {
  return response.json().catch(() => fallback)
}

function cloneCachedValue(value) {
  if (typeof globalThis.structuredClone === 'function') {
    return globalThis.structuredClone(value)
  }

  return JSON.parse(JSON.stringify(value))
}

function buildRequestCacheKey(url, options = {}) {
  const method = String(options.method || 'GET').toUpperCase()
  return `${getAuthToken() || "anonymous"}:${method}:${url}`
}

function clearProfilesCache() {
  requestCache.clear()
  inFlightRequests.clear()
}

async function request(url, options = {}) {
  const { cacheTtlMs = 0, skipCache = false, ...fetchOptions } = options
  const method = String(fetchOptions.method || 'GET').toUpperCase()
  const canCache = method === 'GET' && cacheTtlMs > 0 && !skipCache
  const cacheKey = buildRequestCacheKey(url, fetchOptions)

  if (canCache) {
    const cachedEntry = requestCache.get(cacheKey)
    if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
      return cloneCachedValue(cachedEntry.data)
    }

    const existingRequest = inFlightRequests.get(cacheKey)
    if (existingRequest) {
      return cloneCachedValue(await existingRequest)
    }
  }

  const fetchPromise = (async () => {
  const token = getAuthToken()
  const headers = {
    ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
    ...(fetchOptions.headers || {}),
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(url, { ...fetchOptions, headers })
  const data = await parseJson(response, null)

  if (!response.ok) {
    const statusMessages = {
      401: 'Tu sesión venció. Inicia sesión nuevamente.',
      403: 'No tienes permiso para crear usuarios.',
      405: 'El backend no habilita esta operación.',
      409: 'Ya existe una cuenta con esos datos.',
      422: 'Revisa los datos ingresados; el servidor rechazó el formulario.',
      503: 'El servicio de cuentas no está disponible temporalmente.',
    }
    const detail = Array.isArray(data?.detail)
      ? data.detail.map((item) => item.msg || item.message || String(item)).join(' ')
      : data?.detail
    throw new Error(detail || statusMessages[response.status] || `Error ${response.status}`)
  }

    if (canCache) {
      requestCache.set(cacheKey, {
        data,
        expiresAt: Date.now() + cacheTtlMs,
      })
    }

  return data
  })()

  if (canCache) {
    inFlightRequests.set(cacheKey, fetchPromise)
  }

  try {
    const result = await fetchPromise
    return canCache ? cloneCachedValue(result) : result
  } finally {
    if (canCache) {
      inFlightRequests.delete(cacheKey)
    }
  }
}

export async function listUserProfiles() {
  const result = []
  for (let page = 1; ; page += 1) {
    const rows = await request(`${profilesBase}/?page=${page}&per_page=200`, { cacheTtlMs: 15000 })
    result.push(...rows)
    if (rows.length < 200) return result
  }
}

export function createInstitutionalUser(payload) {
  return request(`${gatewayBase}/users/`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then((data) => {
    clearProfilesCache()
    return data
  })
}

export function updateUserProfile(userId, payload) {
  return request(`${profilesBase}/${userId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  }).then((data) => {
    clearProfilesCache()
    return data
  })
}

export function deactivateUserProfile(userId) {
  return request(`${profilesBase}/${userId}`, { method: 'DELETE' }).then(() => clearProfilesCache())
}

export function unlockUserProfile(userId) {
  return request(`${profilesBase}/${userId}/unlock`, { method: 'POST' }).then((data) => {
    clearProfilesCache()
    return data
  })
}

export function resetUserPassword(userId) {
  return request(`${profilesBase}/${userId}/reset-password`, { method: 'POST' })
}

export function getPasswordPolicy() {
  return request(`${profilesBase}/policy/password`, { cacheTtlMs: 300000 })
}

// Solo identidad minima; no consulta roles administrativos ni datos de seguridad.
export async function listOperationalUsers(purpose) {
  const result = []
  for (let page = 1; ; page += 1) {
    const rows = await request(`${profilesBase}/operational-directory?purpose=${encodeURIComponent(purpose)}&page=${page}&per_page=200`, { cacheTtlMs: 15000 })
    result.push(...rows)
    if (rows.length < 200) return result
  }
}
