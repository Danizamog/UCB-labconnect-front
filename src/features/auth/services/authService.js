import { getAuthToken } from '../../../shared/utils/storage'
import { recordSecurityAuditEvent } from '../../../shared/lib/securityAuditLog'

const gatewayBase = (import.meta.env.VITE_GATEWAY_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '')
const apiBase = gatewayBase.endsWith('/v1') ? gatewayBase.slice(0, -3) : gatewayBase
const AUTH_LOGIN_ENDPOINT = `${apiBase}/auth/login`
const AUTH_INSTITUTIONAL_ENDPOINT = `${apiBase}/auth/institutional`
const AUTH_INSTITUTIONAL_CONFIG_ENDPOINT = `${apiBase}/auth/institutional/config`
const AUTH_VALIDATE_ENDPOINT = `${apiBase}/auth/validate`
const AUTH_LOGOUT_ENDPOINT = `${apiBase}/auth/logout`
const AUTH_REGISTER_ENDPOINT = `${apiBase}/auth/register`

const FRONTEND_GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
const SESSION_VALIDATE_CACHE_TTL_MS = 1000
let validateSessionInFlight = null
let lastValidatedToken = ''
let lastValidateAt = 0
let lastValidateResponse = null

function resetValidateSessionCache() {
  validateSessionInFlight = null
  lastValidatedToken = ''
  lastValidateAt = 0
  lastValidateResponse = null
}

function decodeJwtPayload(token) {
  try {
    const payloadBase64 = token.split('.')[1]
    if (!payloadBase64) return null

    const normalized = payloadBase64.replace(/-/g, '+').replace(/_/g, '/')
    const decoded = atob(normalized)
    return JSON.parse(decoded)
  } catch {
    return null
  }
}

export function persistAuthResponse(data) {
  const token = String(data?.access_token || '').trim()
  if (!token || token === 'undefined' || token === 'null') {
    return {
      success: false,
      message: 'No se recibio token de autenticacion',
    }
  }

  const payload = decodeJwtPayload(token)
  const user = payload
    ? {
        username: payload.sub,
        role: payload.role || 'user',
        user_id: payload.user_id,
        name: payload.name,
        picture: payload.picture,
        auth_provider: payload.auth_provider,
        auth_method: payload.auth_method,
        google_linked: Boolean(payload.google_linked),
        local_password_enabled: Boolean(payload.local_password_enabled),
        permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
        must_change_password: Boolean(payload.must_change_password),
        password_expires_at: payload.password_expires_at || null,
      }
    : null

  localStorage.setItem('token', token)
  localStorage.removeItem('access_token')
  if (user) {
    localStorage.setItem('user', JSON.stringify(user))
  }
  resetValidateSessionCache()

  return { success: true, token, user }
}

function buildUserFromPayload(payload) {
  if (!payload) {
    return null
  }

  return {
    username: payload.subject || payload.sub,
    role: payload.role || 'user',
    user_id: payload.user_id,
    name: payload.name,
    picture: payload.picture,
    auth_provider: payload.auth_provider,
    auth_method: payload.auth_method,
    google_linked: Boolean(payload.google_linked),
    local_password_enabled: Boolean(payload.local_password_enabled),
    permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
    must_change_password: Boolean(payload.must_change_password),
    password_expires_at: payload.password_expires_at || null,
  }
}

function clearStoredSession() {
  localStorage.removeItem('token')
  localStorage.removeItem('access_token')
  localStorage.removeItem('user')
  resetValidateSessionCache()
}

export async function signIn(credentials) {
  const { email, password, captcha_token } = credentials

  try {
    const response = await fetch(AUTH_LOGIN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: email?.trim().toLowerCase(),
        password,
        captcha_token,
      }),
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      recordSecurityAuditEvent({
        category: 'security',
        action: 'login',
        result: 'failed',
        target: credentials.email?.trim().toLowerCase() || null,
        detail: data?.detail || 'Authentication rejected',
      })
      return {
        success: false,
        message: data?.detail || 'No se pudo iniciar sesion',
      }
    }

    const persisted = persistAuthResponse(data)
    recordSecurityAuditEvent({
      category: 'security',
      action: 'login',
      result: persisted.success ? 'success' : 'failed',
      target: credentials.email?.trim().toLowerCase() || null,
    })
    return persisted
  } catch {
    recordSecurityAuditEvent({ category: 'security', action: 'login', result: 'failed', target: credentials.email?.trim().toLowerCase() || null, detail: 'Connection error' })
    return {
      success: false,
      message: 'Error de conexion al autenticarse',
    }
  }
}

export async function registerAccount(payload) {
  try {
    const response = await fetch(AUTH_REGISTER_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      return {
        success: false,
        message: typeof data?.detail === 'string' ? data.detail : 'No se pudo completar el registro',
      }
    }

    return persistAuthResponse(data)
  } catch {
    return {
      success: false,
      message: 'Error de conexion al registrarse',
    }
  }
}

export async function getLoginCaptchaConfig() {
  const response = await fetch(`${apiBase}/auth/captcha/config`, { cache: 'no-store' })
  const data = await response.json().catch(() => null)
  if (!response.ok || typeof data?.enabled !== 'boolean' || typeof data?.configured !== 'boolean') {
    throw new Error('No se pudo verificar la protección del acceso. Vuelve a intentar.')
  }
  return data
}

export async function getInstitutionalSSOConfig() {
  const frontendFallbackConfig = FRONTEND_GOOGLE_CLIENT_ID
    ? {
        enabled: true,
        provider: 'google_oidc',
        client_id: FRONTEND_GOOGLE_CLIENT_ID,
        button_label: 'Continuar con Google UCB',
      }
    : {
        enabled: false,
        provider: null,
        client_id: null,
        button_label: 'Continuar con cuenta institucional',
      }

  try {
    const response = await fetch(AUTH_INSTITUTIONAL_CONFIG_ENDPOINT)
    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      if (frontendFallbackConfig.enabled) {
        return { success: true, config: frontendFallbackConfig }
      }

      return {
        success: false,
        message: data?.detail || 'No se pudo cargar la configuracion del acceso institucional',
      }
    }

    const backendEnabled = Boolean(data?.enabled)
    const backendClientId = data?.client_id || null

    return {
      success: true,
      config: {
        enabled: backendEnabled || frontendFallbackConfig.enabled,
        provider: data?.provider || (frontendFallbackConfig.enabled ? 'google_oidc' : null),
        client_id: backendClientId || frontendFallbackConfig.client_id,
        button_label: data?.button_label || 'Continuar con cuenta institucional',
      },
    }
  } catch {
    if (frontendFallbackConfig.enabled) {
      return { success: true, config: frontendFallbackConfig }
    }

    return {
      success: false,
      message: 'No se pudo cargar la configuracion del acceso institucional',
    }
  }
}

export async function signInWithInstitutionalSSO(credential) {
  try {
    const response = await fetch(AUTH_INSTITUTIONAL_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ credential }),
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      recordSecurityAuditEvent({ category: 'security', action: 'institutional_login', result: 'failed', detail: data?.detail || 'SSO authentication rejected' })
      return {
        success: false,
        message: data?.detail || 'No se pudo iniciar sesion con la cuenta institucional',
      }
    }

    const persisted = persistAuthResponse(data)
    recordSecurityAuditEvent({ category: 'security', action: 'institutional_login', result: persisted.success ? 'success' : 'failed' })
    return persisted
  } catch {
    recordSecurityAuditEvent({ category: 'security', action: 'institutional_login', result: 'failed', detail: 'Connection error' })
    return {
      success: false,
      message: 'Error de conexion al autenticarse con la cuenta institucional',
    }
  }
}

export async function signInWithGoogle(credential) {
  return signInWithInstitutionalSSO(credential)
}

export async function validateSession() {
  const token = getAuthToken()

  if (!token) {
    return {
      success: false,
      shouldLogout: true,
      message: 'No hay sesion activa',
    }
  }

  try {
    if (
      lastValidateResponse &&
      lastValidatedToken === token &&
      Date.now() - lastValidateAt < SESSION_VALIDATE_CACHE_TTL_MS
    ) {
      return typeof globalThis.structuredClone === 'function'
        ? globalThis.structuredClone(lastValidateResponse)
        : JSON.parse(JSON.stringify(lastValidateResponse))
    }

    if (validateSessionInFlight && lastValidatedToken === token) {
      return validateSessionInFlight
    }

    lastValidatedToken = token
    validateSessionInFlight = (async () => {
      const response = await fetch(AUTH_VALIDATE_ENDPOINT, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const data = await response.json().catch(() => ({}))

      // Una validacion anterior al cierre de sesion no debe restaurar el usuario
      // ni invalidar una cuenta que haya iniciado sesion despues.
      if (getAuthToken() !== token) {
        return { success: false, shouldLogout: false }
      }

      if (!response.ok) {
        const shouldLogout = response.status === 401
        if (shouldLogout) {
          recordSecurityAuditEvent({ category: 'security', action: 'session_validate', result: 'failed', detail: 'Session expired or unauthorized' })
          clearStoredSession()
        }

        const failure = {
          success: false,
          shouldLogout,
          message: data?.detail || 'No se pudo validar la sesion',
        }

        lastValidatedToken = token
        lastValidateAt = Date.now()
        lastValidateResponse = failure
        return failure
      }

      const user = buildUserFromPayload(data)
      if (user) {
        localStorage.setItem('user', JSON.stringify(user))
      }

      const successResponse = {
        success: true,
        token,
        user,
        payload: data,
      }

      lastValidatedToken = token
      lastValidateAt = Date.now()
      lastValidateResponse = successResponse
      return successResponse
    })()

    return await validateSessionInFlight
  } catch {
    return {
      success: false,
      shouldLogout: false,
      message: 'No se pudo validar la sesion en este momento',
    }
  } finally {
    validateSessionInFlight = null
  }
}

export async function revokeSession(token = getAuthToken()) {
  if (!token) return
  try {
    recordSecurityAuditEvent({ category: 'security', action: 'session_revoke', result: 'recorded' })
    await fetch(AUTH_LOGOUT_ENDPOINT, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, keepalive: true })
  } catch {
    // El cierre local siempre debe completarse aunque el servidor no responda.
  }
}

export { clearStoredSession }
