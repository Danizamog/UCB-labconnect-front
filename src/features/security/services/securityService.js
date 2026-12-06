import { getAuthToken } from '../../../shared/utils/storage'
import { getSecurityAuditEvents } from '../../../shared/lib/securityAuditLog'

const base = (import.meta.env.VITE_GATEWAY_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '')
const ROLE_HISTORY_PERMISSIONS = ['gestionar_roles', 'asignar_roles', 'revisar_accesos_rbac', 'consultar_auditoria_seguridad']
export const SECURITY_SOURCES = {
  audit: { path: '/security/audit-events', permissions: ['consultar_auditoria_seguridad'], label: 'Auditoría de seguridad' },
  applicationEvents: { path: '/security/application-events', permissions: ['consultar_auditoria_seguridad'], label: 'Logs de aplicación' },
  auth: { path: '/security/auth-events', permissions: ['consultar_eventos_autenticacion'], label: 'Accesos a LabConnect' },
  sessions: { path: '/security/sessions', permissions: ['consultar_sesiones_usuarios'], label: 'Sesiones' },
  incidents: { path: '/security/incidents', permissions: ['consultar_incidentes_seguridad'], label: 'Incidentes' },
  reviews: { path: '/security/access-reviews', permissions: ['revisar_accesos_rbac'], label: 'Revisiones de acceso' },
  roleHistory: { path: '/roles/history?per_page=1', permissions: ROLE_HISTORY_PERMISSIONS, label: 'Cambios de roles' },
}

function get(path, { signal } = {}) {
  return request(path, { signal })
}

async function request(path, options = {}) {
  const { signal, allowEmpty, ...fetchOptions } = options
  const token = getAuthToken()
  const headers = {
    ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: 'Bearer ' + token } : {}),
    ...(fetchOptions.headers || {}),
  }
  const response = await fetch(base + path, { ...fetchOptions, headers, cache: 'no-store', signal })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const messages = {
      401: 'Tu sesión venció. Inicia sesión nuevamente.',
      403: 'No tienes permiso para realizar esta acción.',
      404: 'No se encontró este recurso en el servidor.',
      405: 'Esta operación no está habilitada por el backend.',
      409: 'El registro entra en conflicto con información existente.',
      422: 'Revisa los campos del formulario. El servidor rechazó los datos.',
      503: 'El servicio de seguridad no está disponible temporalmente.',
    }
    const detail = Array.isArray(data?.detail)
      ? data.detail.map((item) => item.msg || item.message || String(item)).join(' ')
      : data?.detail
    if (response.status === 404 && detail === 'Not Found') {
      throw new Error('Esta consulta no está disponible en la versión del servidor en uso.')
    }
    throw new Error(detail || messages[response.status] || 'No se pudo completar la solicitud (' + response.status + ').')
  }
  if (data === null && !(allowEmpty && response.status === 204)) throw new Error('La fuente devolvió una respuesta no válida.')
  return data
}

export async function loadSecurityDashboard(user, { signal } = {}) {
  const allowed = (key) => SECURITY_SOURCES[key].permissions.some((permission) => user?.permissions?.includes(permission))
  const summaryKeys = ['auth', 'sessions', 'incidents'].filter(allowed)
  const [summary, history] = await Promise.allSettled([
    summaryKeys.length ? get('/security/summary', { signal }) : null,
    allowed('roleHistory') ? get(SECURITY_SOURCES.roleHistory.path, { signal }) : null,
  ])
  if (signal?.aborted) throw new DOMException('Consulta cancelada', 'AbortError')
  const errors = summary.status === 'rejected'
    ? summaryKeys.map((key) => ({ key, message: summary.reason?.message || 'Indicador no disponible.' }))
    : [...(summary.value?.errors || [])]
  if (history.status === 'rejected') {
    errors.push({ key: 'roleHistory', message: history.reason?.message || 'Indicador no disponible.' })
  }
  return {
    counts: summary.value?.counts || {},
    asOf: summary.value?.asOf,
    roleChangeCount: history.value ? Number(history.value.totalItems || 0) : null,
    errors: errors.map((item) => ({ ...item, label: SECURITY_SOURCES[item.key]?.label || item.key })),
  }
}

export function keepLastDashboard(previous, next) {
  const result = { ...next, counts: { ...next.counts } }
  for (const item of next.errors) {
    if (item.key === 'roleHistory') result.roleChangeCount = previous.roleChangeCount
    if (Object.hasOwn(previous.counts, item.key)) result.counts[item.key] = previous.counts[item.key]
  }
  return result
}

export function listSecurityRecords(source, filters, options = {}) {
  if (!['audit', 'applicationEvents', 'auth', 'sessions', 'incidents', 'reviews'].includes(source)) throw new Error('Fuente de seguridad no válida.')
  const { path } = SECURITY_SOURCES[source]
  const params = new URLSearchParams({ paginated: 'true', page: String(filters.page || 1), per_page: String(filters.per_page || 20) })
  for (const key of ['query', 'status', 'date_from', 'date_to', 'snapshot_at']) {
    if (filters[key]) params.set(key, filters[key])
  }
  return get(path + '?' + params, options)
}

export function listRiskMatrix(options) {
  return get('/security/risk-matrix', options)
}
export function saveRiskMatrixEntry(payload, id) {
  return request(id ? `/security/risk-matrix/${encodeURIComponent(id)}` : '/security/risk-matrix', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(payload),
  })
}
export function deleteRiskMatrixEntry(id) {
  return request(`/security/risk-matrix/${encodeURIComponent(id)}`, { method: 'DELETE', allowEmpty: true })
}
export function listIncidentRegister(options) {
  return get('/security/incident-register', options)
}
export function saveIncidentRegisterEntry(payload, id) {
  return request(id ? `/security/incident-register/${encodeURIComponent(id)}` : '/security/incident-register', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(payload),
  })
}
export function deleteIncidentRegisterEntry(id) {
  return request(`/security/incident-register/${encodeURIComponent(id)}`, { method: 'DELETE', allowEmpty: true })
}
export async function exportSecurityReport(user) {
  const report = await get('/security/reports/export')
  let roleChanges = []
  if (ROLE_HISTORY_PERMISSIONS.some((permission) => user?.permissions?.includes(permission))) {
    const first = await get('/roles/history?per_page=100&page=1')
    roleChanges = first.items || []
    if (first.totalPages > 1) roleChanges.push(...(await get('/roles/history?per_page=100&page=2')).items)
  }
  return { ...report, role_changes: roleChanges, local_security_logs: getSecurityAuditEvents(), exported_at: new Date().toISOString(),
    export_scope: 'Hasta 200 registros recientes por fuente. Los cambios de roles incluyen responsable, motivo y valores anteriores y nuevos.' }
}
