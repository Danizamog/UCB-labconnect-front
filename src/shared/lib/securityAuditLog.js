const MAX_EVENTS = 200
const STORAGE_KEY = 'labconnect.security.audit-log'

function gatewayBase() {
  return (import.meta.env.VITE_GATEWAY_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '')
}

function apiBase() {
  const base = gatewayBase()
  return base.endsWith('/v1') ? base.slice(0, -3) : base
}

function getStoredEvents() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

function getSessionRecordId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `event-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function recordSecurityAuditEvent({ category = 'application', action, result = 'recorded', target = null, actor = null, detail = null }) {
  const event = {
    id: getSessionRecordId(),
    category,
    action,
    result,
    target,
    actor,
    detail,
    timestamp: new Date().toISOString(),
  }
  const events = [...getStoredEvents(), event].slice(-MAX_EVENTS)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(events))

  const token = localStorage.getItem('token') || localStorage.getItem('access_token') || ''
  const path = category === 'security'
    ? '/security/auth-events'
    : '/security/application-events'

  if (token) {
    void fetch(`${apiBase()}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(event),
      keepalive: true,
    }).catch(() => undefined)
  }
  return event
}

export function getSecurityAuditEvents() {
  return getStoredEvents()
}
