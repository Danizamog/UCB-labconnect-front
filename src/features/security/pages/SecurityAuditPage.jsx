import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, AlertTriangle, ArrowRight, ChevronLeft, ChevronRight, ClipboardCheck, Clock3,
  Download, Eye, FileSearch, History, KeyRound, LayoutDashboard, LogIn, RefreshCw,
  Search, Server, ShieldCheck, Table2,
} from 'lucide-react'
import WorkflowDialog from '../../../shared/components/WorkflowDialog'
import { hasAnyPermission } from '../../../shared/lib/permissions'
import { exportSecurityReport, keepLastDashboard, listSecurityRecords, loadSecurityDashboard, SECURITY_SOURCES } from '../services/securityService'
import usePagedEvidence from '../hooks/usePagedEvidence'
import RoleChangeHistory from '../components/RoleChangeHistory'
import RemediationReport from '../components/RemediationReport'
import SecurityRegistries from '../components/SecurityRegistries'
import { eventLabel, eventResult, humanReason, incidentState, parseSecurityDate, safeAuditText, securityDate, securityDay, sessionState } from '../lib/securityPresentation'
import './SecurityAuditPage.css'

const GROUPS = [
  { sections: [
    { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
  ] },
  { label: 'Monitoreo', sections: [
    { id: 'audit', source: 'audit', label: 'Auditoría de seguridad', icon: Activity, description: 'Consulta el historial de acciones y sus resultados.' },
    { id: 'applicationEvents', source: 'applicationEvents', label: 'Logs de aplicación', icon: Server, description: 'Consulta las creaciones y cancelaciones de reservas registradas por LabConnect.' },
    { id: 'auth', source: 'auth', label: 'Accesos', icon: LogIn, description: 'Revisa inicios de sesión, intentos fallidos y bloqueos de cuenta.' },
    { id: 'sessions', source: 'sessions', label: 'Sesiones', icon: KeyRound, description: 'Consulta cuándo se iniciaron, vencieron o cerraron las sesiones.' },
  ] },
  { label: 'Seguimiento', sections: [
    { id: 'incidents', source: 'incidents', label: 'Incidentes', icon: AlertTriangle, description: 'Revisa los hallazgos de seguridad, su gravedad y su estado.' },
    { id: 'incident-register', registry: 'incidents', permissions: ['consultar_incidentes_seguridad'], label: 'Registro de incidentes', icon: ClipboardCheck, description: 'Consulta los incidentes ingresados y documenta su impacto, urgencia y solución.' },
    { id: 'risks', registry: 'risks', permissions: ['consultar_matriz_riesgos'], label: 'Riesgos', icon: Table2, description: 'Consulta el riesgo inherente y residual de cada activo y los controles definidos.' },
    { id: 'remediation', label: 'Escaneos y correcciones', icon: FileSearch, description: 'Consulta la evidencia del escaneo OWASP ZAP y el seguimiento de los hallazgos.' },
  ] },
  { label: 'Control de acceso', sections: [
    { id: 'roles', source: 'roleHistory', label: 'Cambios de roles', icon: History, description: 'Identifica quién modificó roles o permisos, cuándo y por qué.' },
    { id: 'reviews', source: 'reviews', label: 'Revisiones de acceso', icon: ClipboardCheck, description: 'Consulta las evaluaciones de acceso y las decisiones registradas.' },
  ] },
]

const METRICS = [
  { source: 'auth', label: 'Accesos fallidos', detail: 'Últimas 24 horas', status: 'unsuccessful' },
  { source: 'sessions', label: 'Sesiones vigentes', detail: 'Al momento de la consulta', status: 'active' },
  { source: 'incidents', label: 'Incidentes pendientes', detail: 'Abiertos o en revisión', status: 'unresolved' },
  { source: 'roleHistory', label: 'Cambios de roles', detail: 'Historial completo' },
]

const EVENT_STATUSES = [['success', 'Correctos'], ['failed', 'Fallidos'], ['blocked', 'Bloqueados'], ['recorded', 'Registrados']]
const RECORD_VIEWS = {
  audit: { search: 'Cuenta, actividad o motivo', columns: ['Actividad', 'Responsable', 'Resultado', 'Fecha'], statuses: EVENT_STATUSES },
  applicationEvents: { search: 'Actividad, cuenta o ID de reserva', columns: ['Actividad', 'Responsable', 'Resultado', 'Fecha'], statuses: EVENT_STATUSES },
  auth: { search: 'Cuenta, actividad o motivo', columns: ['Actividad', 'Cuenta', 'Resultado', 'Fecha'], statuses: [['unsuccessful', 'Fallidos o bloqueados'], ...EVENT_STATUSES] },
  sessions: { search: 'Cuenta o motivo', columns: ['Cuenta', 'Inicio de sesión', 'Estado', 'Vencimiento'], statuses: [['active', 'Vigentes'], ['expired', 'Vencidas'], ['revoked', 'Cerradas o revocadas'], ['unknown', 'Sin confirmar']] },
  incidents: { search: 'Incidente, gravedad o responsable', columns: ['Incidente', 'Gravedad', 'Estado', 'Fecha'], statuses: [['unresolved', 'Pendientes'], ['open', 'Abiertos'], ['review', 'En revisión'], ['closed', 'Resueltos']], empty: 'Todavía no hay hallazgos de seguridad registrados' },
  reviews: { search: 'Periodo, rol o cuenta', columns: ['Revisión', 'Cuenta revisada', 'Decisión', 'Fecha'], empty: 'Todavía no hay revisiones de acceso' },
}

const EMPTY_DATA = { errors: [], roleChangeCount: null, counts: {} }
const EMPTY_PAGE = { items: [], totalItems: 0, totalPages: 0, page: 1 }
const number = new Intl.NumberFormat('es-BO')
const severityLabel = (value) => ({ critical: 'Crítica', high: 'Alta', medium: 'Media', low: 'Baja', critica: 'Crítica', crítica: 'Crítica', alta: 'Alta', media: 'Media', baja: 'Baja' })[String(value).toLowerCase()] || 'Sin clasificar'
const decisionLabel = (value) => ({
  approved: 'Acceso confirmado', maintain: 'Mantener acceso', mantener: 'Mantener acceso',
  revoke: 'Retirar acceso', revoked: 'Acceso retirado', retirar: 'Retirar acceso',
  rejected: 'Rechazado', pending: 'Pendiente', reviewed: 'Revisado',
})[value] || (value ? 'Decisión registrada' : 'Sin decisión registrada')

function sectionForHash(hash, sections) {
  if (hash === 'scans') return 'remediation'
  if (hash === 'registries') return sections.some(({ id }) => id === 'risks') ? 'risks' : 'incident-register'
  return hash
}

function SecurityAuditPage({ user, currentHash, onNavigate }) {
  const [data, setData] = useState(EMPTY_DATA)
  const [localSection, setLocalSection] = useState(() => window.location.hash)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [exportError, setExportError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [revision, setRevision] = useState(0)
  const heading = useRef(null)
  const focusHeading = useRef(false)
  const permissionSignature = JSON.stringify([...new Set(user?.permissions || [])].sort())
  const userId = user?.user_id || ''
  const accessContext = useMemo(() => ({ user_id: userId, permissions: JSON.parse(permissionSignature) }), [userId, permissionSignature])
  const capabilities = (section) => section.permissions || SECURITY_SOURCES[section.source]?.permissions
  const groups = GROUPS.map((group) => ({
    ...group, sections: group.sections.filter((section) => !capabilities(section) || hasAnyPermission(user, capabilities(section))),
  })).filter((group) => group.sections.length)
  const sections = groups.flatMap((group) => group.sections)
  const hash = (currentHash ?? localSection).replace(/^#/, '')
  const [sectionHash, presetStatus] = hash.split('?')
  const active = sections.find((section) => section.id === sectionForHash(sectionHash, sections)) || sections[0]
  const SectionIcon = active.icon

  useEffect(() => {
    const controller = new AbortController()
    loadSecurityDashboard(accessContext, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        setData((previous) => keepLastDashboard(previous, result))
        if (Object.keys(result.counts).length || result.roleChangeCount != null) {
          setUpdatedAt(result.asOf || new Date().toISOString())
        }
        setLoadError('')
      })
      .catch((err) => { if (!controller.signal.aborted) setLoadError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [accessContext, revision])

  useEffect(() => {
    if (focusHeading.current) {
      heading.current?.focus()
      focusHeading.current = false
    }
  }, [active.id, hash])

  function refresh() {
    setLoading(true)
    setLoadError('')
    setRevision((value) => value + 1)
  }

  function openSection(id, status) {
    const destination = sectionPath(id, status)
    if (hash !== destination.split('#')[1]) focusHeading.current = true
    setLocalSection(destination.slice(destination.indexOf('#')))
    if (onNavigate) onNavigate(destination)
    else window.history.replaceState(window.history.state, '', destination)
  }

  function navigate(event, id, status) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    openSection(id, status)
  }

  async function exportReport() {
    setExporting(true)
    setExportError('')
    try {
      const report = await exportSecurityReport(user)
      const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'evidencia-seguridad-' + securityDay(new Date().toISOString()) + '.json'
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      setExportError('No se pudo exportar la evidencia. ' + err.message)
    } finally {
      setExporting(false)
    }
  }

  return (
    <section className="security-page" aria-labelledby="security-title">
      <header className="security-hero">
        <div className="security-hero-main">
          <span className="security-hero-icon"><ShieldCheck size={28} aria-hidden="true" /></span>
          <div>
            <h1 id="security-title">Seguridad</h1>
            <p>Consulta la actividad de LabConnect y da seguimiento a incidentes y riesgos.</p>
          </div>
        </div>
        <div className="security-actions">
          <button type="button" className="security-button" disabled={loading} onClick={refresh}>
            <RefreshCw size={16} className={loading ? 'security-spin' : ''} /> {loading ? 'Actualizando…' : 'Actualizar'}
          </button>
          {hasAnyPermission(user, ['exportar_reportes_seguridad']) ? (
            <button type="button" className="security-button is-primary" disabled={exporting} onClick={exportReport}>
              <Download size={16} /> {exporting ? 'Preparando…' : 'Exportar evidencia'}
            </button>
          ) : null}
        </div>
      </header>
      {exportError ? <p className="security-alert is-error" role="alert">{exportError}</p> : null}
      <div className="security-workspace">
        <label className="security-mobile-nav">Sección de seguridad
          <select value={active.id} onChange={(event) => openSection(event.target.value)}>
            <option value="overview">Resumen</option>
            {groups.filter((group) => group.label).map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.sections.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <nav className="security-nav" aria-label="Secciones de seguridad">
          {groups.map((group) => (
            <div className="security-nav-group" key={group.label || 'overview'}>
              {group.label ? <p>{group.label}</p> : null}
              {group.sections.map(({ id, label, icon }) => (
                <a key={id} href={sectionPath(id)} aria-current={active.id === id ? 'page' : undefined} onClick={(event) => navigate(event, id)}>
                  {createElement(icon, { size: 17, 'aria-hidden': true })} <span>{label}</span>
                </a>
              ))}
            </div>
          ))}
        </nav>
        <article className="security-panel" aria-labelledby="security-section-title">
          <header className="security-panel-heading">
            <span className="security-panel-icon"><SectionIcon size={21} aria-hidden="true" /></span>
            <div>
              <h2 id="security-section-title" tabIndex={-1} ref={heading}>{active.label}</h2>
              {active.description ? <p>{active.description}</p> : null}
            </div>
            {active.id === 'incidents' ? (
              <a className="security-button security-panel-link" href={sectionPath('incident-register')} onClick={(event) => navigate(event, 'incident-register')}>
                Ver registro de incidentes <ArrowRight size={15} aria-hidden="true" />
              </a>
            ) : null}
          </header>
          <div className="security-panel-content">
            {active.id === 'overview' ? (
              <Overview data={data} loading={loading} error={loadError} sections={sections} navigate={navigate} />
            ) : null}
            {active.id === 'remediation' ? <RemediationReport /> : null}
            {active.registry ? <SecurityRegistries key={active.registry} user={user} registry={active.registry} refreshKey={revision} /> : null}
            {sections.filter((section) => section.source).map((section) => {
              const enabled = active.id === section.id
              return (
                <div key={section.id} hidden={!enabled}>
                  {section.id === 'roles'
                    ? <RoleChangeHistory enabled={enabled} refreshKey={revision} />
                    : <SecurityRecords key={enabled ? presetStatus : undefined} source={section.source} enabled={enabled} refreshKey={revision} presetStatus={enabled ? presetStatus : undefined} />}
                </div>
              )
            })}
          </div>
          <footer className="security-page-footer">
            {active.id === 'overview' && updatedAt ? <span><Clock3 size={14} /> Indicadores consultados el {securityDate(updatedAt)}</span> : null}
            <span>Horario de Bolivia · UTC−4</span>
          </footer>
        </article>
      </div>
    </section>
  )
}

function sectionPath(id, status) {
  return '/app/seguridad#' + id + (status ? '?estado=' + status : '')
}

function Overview({ data, loading, error, sections, navigate }) {
  const metrics = METRICS.flatMap((metric) => {
    const section = sections.find(({ source }) => source === metric.source)
    return section ? [{ ...metric, section }] : []
  })
  const shortcuts = sections.filter(({ id }) => ['audit', 'applicationEvents', 'risks', 'incident-register'].includes(id))
  return (
    <>
      {error ? <p className="security-alert is-error" role="alert">{error}</p> : null}
      {data.errors.length ? (
        <details className="security-alert is-warning">
          <summary>{data.errors.length === 1 ? 'Un indicador no se pudo actualizar' : data.errors.length + ' indicadores no se pudieron actualizar'}</summary>
          <ul>{data.errors.map((item) => <li key={item.key}><strong>{item.label}.</strong> {item.message}</li>)}</ul>
        </details>
      ) : null}
      {metrics.length ? (
        <div className="security-metrics" aria-label="Indicadores de seguridad">
          {metrics.map(({ section, label, source, detail, status }) => {
            const { id, icon: Icon } = section
            const value = source === 'roleHistory' ? data.roleChangeCount : data.counts[source]
            const isStale = value != null && data.errors.some((item) => item.key === source)
            return (
              <a key={id} href={sectionPath(id, status)} onClick={(event) => navigate(event, id, status)} className={value > 0 && (source === 'incidents' || source === 'auth') ? 'has-attention' : ''}>
                <span className="security-metric-top"><Icon size={18} aria-hidden="true" /><ArrowRight size={16} aria-hidden="true" /></span>
                <strong className={value == null ? 'is-unavailable' : ''}>{value != null ? number.format(value) : loading ? '…' : 'Sin datos'}</strong>
                <span>{label}</span>
                <small>{isStale ? 'Último dato disponible' : detail}</small>
              </a>
            )
          })}
        </div>
      ) : null}
      {shortcuts.length ? (
        <section className="security-shortcuts">
          <h3>Accesos rápidos</h3>
          <div>
            {shortcuts.map(({ id, label, description, icon }) => (
              <a href={sectionPath(id)} onClick={(event) => navigate(event, id)} key={id}>
                {createElement(icon, { size: 18, 'aria-hidden': true })}
                <span><strong>{label}</strong><small>{description}</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      ) : null}
    </>
  )
}

function recordDate(record, source, column = 'event') {
  if (source === 'sessions') return column === 'expires' ? record.expires_at : record.issued_at || record.created
  return record.created || record.updated
}

function recordInfo(record, source, now) {
  if (source === 'sessions') return {
    title: record.email || 'Cuenta no registrada',
    actor: securityDate(recordDate(record, source)),
    date: recordDate(record, source, 'expires'), state: sessionState(record, now),
  }
  if (source === 'incidents') return {
    title: record.title || 'Incidente sin título', note: record.description,
    actor: severityLabel(record.severity), date: recordDate(record, source), state: incidentState(record),
  }
  if (source === 'reviews') return {
    title: record.role_name || 'Revisión de acceso', note: record.period,
    actor: record.email || record.user_id, date: recordDate(record, source),
    state: { label: decisionLabel(record.decision), tone: record.decision === 'pending' ? 'warning' : 'neutral' },
  }
  return {
    title: eventLabel(record),
    note: record.reason ? humanReason(record.reason) : source === 'applicationEvents' && record.target_id ? 'Reserva ' + record.target_id : '',
    actor: record.actor_email || record.email || record.actor_id || record.user_id,
    date: recordDate(record, source), state: eventResult(record),
  }
}

function Badge({ state }) {
  return <span className={'security-badge is-' + state.tone}><span aria-hidden="true" />{state.label}</span>
}

function SecurityRecords({ source, enabled, refreshKey, presetStatus }) {
  const view = RECORD_VIEWS[source]
  const preset = new URLSearchParams(presetStatus).get('estado')
  const initialStatus = view.statuses?.some(([key]) => key === preset) ? preset : ''
  const fetchPage = useCallback((filters, options) => listSecurityRecords(source, filters, options), [source])
  const { filters, data: result, loading, error, lastSuccess, update, retry, clearFilters } = usePagedEvidence(fetchPage, { enabled, refreshKey, initialFilters: { status: initialStatus } })
  const [detail, setDetail] = useState(null)
  const data = result || EMPTY_PAGE
  const pages = Math.max(1, data.totalPages)
  const now = parseSecurityDate(data.snapshotAt || lastSuccess)?.getTime() || 0
  const filtered = Boolean(filters.query.trim() || filters.status || filters.date_from || filters.date_to)
  const resultText = number.format(data.totalItems) + (data.totalItems === 1 ? ' registro' : ' registros')

  return (
    <>
      <div className="security-record-filters">
        <label className="security-search">
          Buscar
          <span><Search size={17} aria-hidden="true" /><input type="search" maxLength={150} value={filters.query} placeholder={view.search} onChange={(event) => update('query', event.target.value)} /></span>
        </label>
        {view.statuses ? (
          <label className="security-state-filter">{view.columns[2]}
            <select value={filters.status} onChange={(event) => update('status', event.target.value)}>
              <option value="">Todos</option>
              {view.statuses.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        ) : null}
        <label>Desde<input type="date" value={filters.date_from} onChange={(event) => update('date_from', event.target.value)} /></label>
        <label>Hasta<input type="date" value={filters.date_to} onChange={(event) => update('date_to', event.target.value)} /></label>
        {filtered ? <button type="button" className="security-button security-clear" onClick={clearFilters}>Limpiar filtros</button> : null}
      </div>

      {error ? (
        <div className="security-source-error" role="alert">
          <AlertTriangle size={20} aria-hidden="true" />
          <div><strong>No se pudo cargar la consulta</strong><p>{error}</p>{lastSuccess ? <p>Se muestra la consulta de {securityDate(lastSuccess)}.</p> : null}</div>
          <button type="button" className="security-button" onClick={retry}><RefreshCw size={15} /> Reintentar</button>
        </div>
      ) : null}
      {loading && !result ? (
        <div className="security-empty" role="status"><RefreshCw size={24} className="security-spin" aria-hidden="true" /><strong>Cargando registros…</strong></div>
      ) : null}

      {result ? (
        <>
          <p className="security-record-count" role="status">{loading ? 'Actualizando resultados…' : resultText}</p>
          {data.items.length ? (
            <div className="security-table-scroll" tabIndex={0} role="region" aria-label="Resultados de la consulta" aria-busy={loading}>
              <table className="security-table security-record-table">
                <thead><tr>{view.columns.map((column) => <th key={column} scope="col">{column}</th>)}<th scope="col">Detalle</th></tr></thead>
                <tbody>
                  {data.items.map((record, index) => {
                    const row = recordInfo(record, source, now)
                    return (
                      <tr key={record.id || index}>
                        <td><strong>{safeAuditText(row.title)}</strong>{row.note ? <small>{safeAuditText(row.note)}</small> : null}</td>
                        <td>{safeAuditText(row.actor) || 'Sin identificar'}</td>
                        <td><Badge state={row.state} /></td>
                        <td><time dateTime={parseSecurityDate(row.date)?.toISOString()}>{securityDate(row.date)}</time></td>
                        <td><button className="security-detail-button" type="button" aria-label={'Ver detalle de ' + safeAuditText(row.title)} onClick={() => setDetail(record)}><Eye size={16} aria-hidden="true" /> Ver</button></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="security-empty">
              {filtered ? <Search size={25} aria-hidden="true" /> : <ClipboardCheck size={25} aria-hidden="true" />}
              <strong>{filtered ? 'Sin coincidencias' : view.empty || 'Todavía no hay registros'}</strong>
              {filtered ? <p>Prueba otra búsqueda o amplía el rango de fechas.</p> : null}
            </div>
          )}
          {data.items.length || data.totalItems ? (
            <div className="security-record-pagination">
              <label>Por página
                <select aria-label="Registros por página" value={filters.per_page} onChange={(event) => update('per_page', Number(event.target.value))}>
                  {[20, 50, 100].map((value) => <option value={value} key={value}>{value}</option>)}
                </select>
              </label>
              <span>Página {data.page} de {pages}</span>
              <button type="button" aria-label="Página anterior" disabled={loading || data.page <= 1} onClick={() => update('page', data.page - 1)}><ChevronLeft size={18} /></button>
              <button type="button" aria-label="Página siguiente" disabled={loading || data.page >= pages} onClick={() => update('page', data.page + 1)}><ChevronRight size={18} /></button>
            </div>
          ) : null}
        </>
      ) : null}
      {enabled && detail ? <RecordDetail source={source} record={detail} now={now} onClose={() => setDetail(null)} /> : null}
    </>
  )
}

function RecordDetail({ source, record, now, onClose }) {
  const row = recordInfo(record, source, now)
  let facts
  if (source === 'sessions') {
    facts = [
      ['Cuenta', record.email], ['Inicio de sesión', securityDate(recordDate(record, source))],
      ['Vencimiento', securityDate(row.date)], ['Revocación', record.revoked_at ? securityDate(record.revoked_at) : ''],
      ['Motivo del cierre', record.reason ? humanReason(record.reason) : ''],
    ]
  } else if (source === 'incidents') {
    facts = [['Descripción', record.description], ['Gravedad', row.actor], ['Responsable del seguimiento', record.responsible]]
  } else if (source === 'reviews') {
    facts = [
      ['Periodo revisado', record.period], ['Rol evaluado', record.role_name], ['Cuenta revisada', row.actor],
      ['Responsable de la revisión', record.reviewer_id], ['Observación', record.observation],
    ]
  } else {
    const typeLabels = { user: 'Cuenta de usuario', laboratory: 'Laboratorio', role: 'Rol', laboratory_reservation: 'Reserva de laboratorio' }
    facts = [
      ['Cuenta o responsable', row.actor], ['Motivo', record.reason ? humanReason(record.reason) : ''],
      ['Tipo de recurso', typeLabels[record.target_type] || record.target_type], ['ID del recurso', record.target_id],
    ]
    if (record.target_type === 'laboratory_reservation' && record.metadata?.laboratory_id) facts.push(['ID del laboratorio', record.metadata.laboratory_id])
  }
  return (
    <WorkflowDialog
      title={safeAuditText(row.title)}
      description={securityDate(recordDate(record, source))}
      icon={source === 'sessions' ? KeyRound : ShieldCheck}
      onClose={onClose}
      footer={<button type="button" className="security-button" onClick={onClose}>Cerrar detalle</button>}
    >
      <div className="security-detail-state"><Badge state={row.state} /></div>
      <dl className="security-detail-facts">
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{safeAuditText(value) || 'Sin registrar'}</dd></div>)}
      </dl>
      {record.id ? <p className="security-detail-reference">Referencia del registro · {safeAuditText(record.id)}</p> : null}
    </WorkflowDialog>
  )
}

export default SecurityAuditPage
