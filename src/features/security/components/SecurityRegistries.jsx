import { useEffect, useState } from 'react'
import { Download, Pencil, Save, Trash2, X } from 'lucide-react'
import { downloadCsv } from '../../../shared/utils/exportCsv'
import './SecurityRegistries.css'

const RISK_KEY = 'labconnect.security.riskMatrix.v1'
const INCIDENT_KEY = 'labconnect.security.incidentRegister.v1'
const TREATMENTS = ['Aceptar', 'Reducir', 'Evitar', 'Compartir']
const CONTROL_TYPES = ['P', 'D', 'C']
const CONTROL_LEVELS = ['A', 'S', 'M']
const CONTROL_FREQUENCIES = ['D', 'S', 'M', 'A', 'PT']
const IMPACTS = ['Alto', 'Medio', 'Bajo']
const URGENCIES = ['Alta', 'Media', 'Baja']
const TYPOLOGIES = [
  '1. Pérdida de servicio', '2. Pérdida de equipo o instalaciones', '3. Sobrecargo o mal funcionamiento del sistema',
  '4. Errores humanos', '5. Incumplimiento de políticas o procedimientos', '6. Deficiencias de controles de seguridad física',
  '7. Cambios incontrolables en el sistema', '8. Mal funcionamiento del software', '9. Mal funcionamiento del hardware',
  '10. Código malicioso', '11. Denegación de servicio', '12. Errores resultantes de datos incompletos o no actualizados',
  '13. Violaciones en la confidencialidad e integridad de la información', '14. Mal uso de los sistemas de información',
  '15. Accesos no autorizados exitosos', '16. Intentos recurrentes y no recurrentes de acceso no autorizado',
  '17. Configuración débil en servidores', '18. Falla de componentes de Hw',
]

const RISK_SEED = [
  { id: 1, activo: 'Aplicación Core (API Gateway)', amenaza: 'Configuración insegura: cabeceras de seguridad faltantes', consecuencia: 'MIME-sniffing y carga de recursos entre orígenes', p: 3, i: 2, tratamiento: 'Reducir', controles: 'Middleware en el gateway que agrega nosniff y cross-origin', tipo: 'P', nivel: 'A', frecuencia: 'PT', pr: 1, ir: 1 },
  { id: 2, activo: 'Aplicación Core (role-service)', amenaza: 'Errores 500 en /api/v1/roles cuando PocketBase rechazaba las credenciales', consecuencia: 'Servicio de roles no disponible', p: 4, i: 2, tratamiento: 'Reducir', controles: 'Credenciales de PocketBase corregidas y servicio reconectado', tipo: 'C', nivel: 'M', frecuencia: 'D', pr: 1, ir: 2 },
  { id: 3, activo: 'Plataforma de usuarios', amenaza: 'Credenciales de superusuario y SECRET_KEY compartidos en el chat', consecuencia: 'Acceso total a la base de datos y suplantación de sesiones', p: 3, i: 5, tratamiento: 'Reducir', controles: 'Pendiente: rotar la contraseña del superusuario y el SECRET_KEY', tipo: 'P', nivel: 'M', frecuencia: 'PT', pr: 2, ir: 5 },
  { id: 4, activo: 'Plataforma de usuarios', amenaza: 'El registro revela si un correo ya tiene cuenta', consecuencia: 'Enumeración de cuentas institucionales', p: 4, i: 3, tratamiento: 'Reducir', controles: 'Pendiente: límite de intentos por IP y mensaje genérico', tipo: 'P', nivel: 'A', frecuencia: 'PT', pr: 4, ir: 3 },
  { id: 5, activo: 'Plataforma de usuarios', amenaza: 'Registro sin verificación del correo', consecuencia: 'Cuentas creadas con correos que no pertenecen a la persona', p: 4, i: 3, tratamiento: 'Reducir', controles: 'Dominio institucional, rol Invitado por defecto. Pendiente: enlace de verificación', tipo: 'P', nivel: 'A', frecuencia: 'PT', pr: 3, ir: 2 },
  { id: 6, activo: 'Plataforma de usuarios', amenaza: 'El tipo de usuario lo declara el solicitante', consecuencia: 'Formato de correo de docente sin validación de cargo', p: 3, i: 2, tratamiento: 'Reducir', controles: 'Todas las cuentas nuevas reciben rol Invitado', tipo: 'P', nivel: 'M', frecuencia: 'PT', pr: 2, ir: 1 },
  { id: 7, activo: 'Plataforma de usuarios (auth-service)', amenaza: 'Falta de pistas de auditoría de eventos de seguridad', consecuencia: 'Inexistencia de trazabilidad de eventos', p: 3, i: 4, tratamiento: 'Reducir', controles: 'Auditoría de 13 tipos de evento en consola y en security_audit_event', tipo: 'D', nivel: 'A', frecuencia: 'PT', pr: 1, ir: 3 },
  { id: 8, activo: 'Aplicación Core (reservas)', amenaza: 'Falta de trazabilidad en operaciones de reserva', consecuencia: 'Sin evidencia de reservas creadas o canceladas', p: 3, i: 3, tratamiento: 'Reducir', controles: 'Logs de aplicación para reservation.created y reservation.cancelled', tipo: 'D', nivel: 'A', frecuencia: 'PT', pr: 2, ir: 2 },
  { id: 9, activo: 'Aplicación Administrativa (inventario, roles, insumos)', amenaza: 'Falta de trazabilidad en préstamos, cambios de roles y reservas de insumos', consecuencia: 'Sin evidencia de operaciones críticas', p: 3, i: 3, tratamiento: 'Reducir', controles: 'Pendiente: logs en inventory-service, role-service y supply-reservation-service', tipo: 'D', nivel: 'A', frecuencia: 'PT', pr: 3, ir: 3 },
]

const INCIDENT_SEED = [
  { id: 1, descripcion: 'Errores 500 en /api/v1/roles por credenciales de PocketBase rechazadas', ocurrencia: '2026-12-02', solucion: '2026-12-03', activos: 'Servicio de roles; gateway', tipologia: '8. Mal funcionamiento del software', amenaza: 'Dependencia caída por credenciales inválidas', impacto: 'Medio', urgencia: 'Media', solucionAplicada: 'Credenciales de PocketBase corregidas. Re-escaneo ZAP sin errores 500' },
  { id: 2, descripcion: 'ZAP detecta cabecera X-Content-Type-Options ausente', ocurrencia: '2026-12-02', solucion: '2026-12-03', activos: 'API Gateway', tipologia: '17. Configuración débil en servidores', amenaza: 'MIME-sniffing', impacto: 'Bajo', urgencia: 'Baja', solucionAplicada: 'Middleware de cabeceras en el gateway. Re-escaneo sin alerta' },
  { id: 3, descripcion: 'ZAP detecta cabecera Cross-Origin-Resource-Policy ausente', ocurrencia: '2026-12-02', solucion: '2026-12-03', activos: 'API Gateway', tipologia: '17. Configuración débil en servidores', amenaza: 'Carga de recursos entre orígenes', impacto: 'Bajo', urgencia: 'Baja', solucionAplicada: 'Middleware con cross-origin. Re-escaneo sin alerta' },
  { id: 4, descripcion: 'Credenciales de superusuario de PocketBase y SECRET_KEY compartidos en el chat', ocurrencia: '2026-12-02', solucion: '', activos: 'PocketBase; auth-service', tipologia: '13. Violaciones en la confidencialidad e integridad de la información', amenaza: 'Divulgación de credenciales', impacto: 'Alto', urgencia: 'Alta', solucionAplicada: 'Pendiente: rotar la contraseña del superusuario y el SECRET_KEY' },
  { id: 5, descripcion: 'Credenciales de PocketBase rechazadas; auth-service y role-service sin conexión a la base', ocurrencia: '2026-12-03', solucion: '2026-12-03', activos: 'auth-service; role-service', tipologia: '1. Pérdida de servicio', amenaza: 'Credenciales inválidas', impacto: 'Alto', urgencia: 'Alta', solucionAplicada: 'Credenciales vigentes restauradas; readiness 200' },
  { id: 6, descripcion: 'El registro revela si un correo ya tiene cuenta', ocurrencia: '2026-12-02', solucion: '', activos: 'auth-service (registro)', tipologia: '13. Violaciones en la confidencialidad e integridad de la información', amenaza: 'Enumeración de cuentas', impacto: 'Medio', urgencia: 'Media', solucionAplicada: 'Pendiente: límite de intentos por IP y mensaje genérico' },
  { id: 7, descripcion: 'Registro sin verificación del correo', ocurrencia: '2026-12-02', solucion: '', activos: 'auth-service (registro)', tipologia: '15. Accesos no autorizados exitosos', amenaza: 'Cuentas con correos ajenos', impacto: 'Medio', urgencia: 'Media', solucionAplicada: 'Dominio institucional y rol Invitado. Pendiente: enlace de verificación' },
]

const EMPTY_RISK = { activo: '', amenaza: '', consecuencia: '', p: 1, i: 1, tratamiento: 'Reducir', controles: '', tipo: 'P', nivel: 'A', frecuencia: 'PT', pr: 1, ir: 1 }
const EMPTY_INCIDENT = { descripcion: '', ocurrencia: '', solucion: '', activos: '', tipologia: TYPOLOGIES[0], amenaza: '', impacto: 'Medio', urgencia: 'Media', solucionAplicada: '' }

function riskLevel(score) {
  if (score <= 4) return 'Bajo'
  if (score <= 9) return 'Moderado'
  if (score <= 16) return 'Alto'
  return 'Extremo'
}

const CRITICITY_TABLE = {
  Alto: { Alta: 'Crítico', Media: 'Crítico', Baja: 'Moderado' },
  Medio: { Alta: 'Crítico', Media: 'Moderado', Baja: 'Leve' },
  Bajo: { Alta: 'Moderado', Media: 'Leve', Baja: 'Leve' },
}

function incidentCriticity(impact, urgency) {
  return CRITICITY_TABLE[impact]?.[urgency] || 'Leve'
}

function ClassificationMatrix() {
  const rows = ['Alta', 'Media', 'Baja']
  const columns = ['Alto', 'Medio', 'Bajo']
  return (
    <table className="sr-classification" aria-label="Matriz de clasificación de incidentes">
      <thead>
        <tr><th>Urgencia \ Impacto</th>{columns.map((c) => <th key={c}>{c.toUpperCase()}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((urgency) => (
          <tr key={urgency}>
            <th>{urgency}</th>
            {columns.map((impact) => {
              const label = incidentCriticity(impact, urgency)
              return <td key={impact} className={`is-${label.toLowerCase()}`}>{label}</td>
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function useRecords(key, seed) {
  const [records, setRecords] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? JSON.parse(raw) : seed
    } catch {
      return seed
    }
  })
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(records))
  }, [key, records])
  return [records, setRecords]
}

const nextId = (records) => (records.reduce((max, record) => Math.max(max, record.id), 0) + 1)

function RiskPanel() {
  const [records, setRecords] = useRecords(RISK_KEY, RISK_SEED)
  const [draft, setDraft] = useState(EMPTY_RISK)
  const [editingId, setEditingId] = useState(null)

  const update = (name, value) => setDraft((previous) => ({ ...previous, [name]: value }))
  const numeric = (value) => Number(value)

  const save = (event) => {
    event.preventDefault()
    const payload = { ...draft, p: numeric(draft.p), i: numeric(draft.i), pr: numeric(draft.pr), ir: numeric(draft.ir) }
    if (editingId) {
      setRecords((previous) => previous.map((record) => (record.id === editingId ? { ...payload, id: editingId } : record)))
    } else {
      setRecords((previous) => [...previous, { ...payload, id: nextId(previous) }])
    }
    setDraft(EMPTY_RISK)
    setEditingId(null)
  }

  const edit = (record) => {
    setDraft({ ...record })
    setEditingId(record.id)
  }

  const remove = (id) => {
    if (window.confirm('¿Eliminar este riesgo del registro?')) {
      setRecords((previous) => previous.filter((record) => record.id !== id))
    }
  }

  const exportCsv = () => downloadCsv('matriz-riesgos-labconnect', [
    { label: 'No.', value: (row) => row.id },
    { label: 'Activo', value: (row) => row.activo },
    { label: 'Amenaza / vulnerabilidad', value: (row) => row.amenaza },
    { label: 'Consecuencia / riesgo', value: (row) => row.consecuencia },
    { label: 'P', value: (row) => row.p },
    { label: 'I', value: (row) => row.i },
    { label: 'Riesgo inherente', value: (row) => row.p * row.i },
    { label: 'Nivel', value: (row) => riskLevel(row.p * row.i) },
    { label: 'Tratamiento', value: (row) => row.tratamiento },
    { label: 'Controles', value: (row) => row.controles },
    { label: 'Tipo', value: (row) => row.tipo },
    { label: 'Nivel control', value: (row) => row.nivel },
    { label: 'Frecuencia', value: (row) => row.frecuencia },
    { label: 'P residual', value: (row) => row.pr },
    { label: 'I residual', value: (row) => row.ir },
    { label: 'Riesgo residual', value: (row) => row.pr * row.ir },
    { label: 'Nivel residual', value: (row) => riskLevel(row.pr * row.ir) },
  ], records)

  return (
    <div className="sr-panel">
      <p className="sr-title">MATRIZ DE ANÁLISIS DE RIESGOS DE SEGURIDAD DE INFORMACIÓN</p>
      <form className="sr-form" onSubmit={save}>
        <label className="sr-wide">Activo de información<input value={draft.activo} onChange={(e) => update('activo', e.target.value)} required /></label>
        <label className="sr-wide">Amenaza / vulnerabilidad<input value={draft.amenaza} onChange={(e) => update('amenaza', e.target.value)} required /></label>
        <label className="sr-wide">Consecuencia / riesgo<input value={draft.consecuencia} onChange={(e) => update('consecuencia', e.target.value)} required /></label>
        <label>Probabilidad (P)<select value={draft.p} onChange={(e) => update('p', e.target.value)}>{[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        <label>Impacto (I)<select value={draft.i} onChange={(e) => update('i', e.target.value)}>{[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        <label>Tratamiento<select value={draft.tratamiento} onChange={(e) => update('tratamiento', e.target.value)}>{TREATMENTS.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="sr-wide">Controles a implementar<input value={draft.controles} onChange={(e) => update('controles', e.target.value)} /></label>
        <label>Tipo de control<select value={draft.tipo} onChange={(e) => update('tipo', e.target.value)}>{CONTROL_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Nivel de control<select value={draft.nivel} onChange={(e) => update('nivel', e.target.value)}>{CONTROL_LEVELS.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Frecuencia<select value={draft.frecuencia} onChange={(e) => update('frecuencia', e.target.value)}>{CONTROL_FREQUENCIES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>P residual<select value={draft.pr} onChange={(e) => update('pr', e.target.value)}>{[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        <label>I residual<select value={draft.ir} onChange={(e) => update('ir', e.target.value)}>{[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
        <p className="sr-preview">Riesgo inherente: <strong>{draft.p * draft.i}</strong> ({riskLevel(draft.p * draft.i)}) · Riesgo residual: <strong>{draft.pr * draft.ir}</strong> ({riskLevel(draft.pr * draft.ir)})</p>
        <div className="sr-actions">
          <button type="submit" className="sr-primary"><Save size={15} /> {editingId ? 'Guardar cambios' : 'Agregar riesgo'}</button>
          {editingId ? <button type="button" onClick={() => { setDraft(EMPTY_RISK); setEditingId(null) }}><X size={15} /> Cancelar</button> : null}
          <button type="button" onClick={exportCsv}><Download size={15} /> Exportar CSV</button>
        </div>
      </form>

      <div className="security-table-scroll" tabIndex={0} role="region" aria-label="Matriz de riesgos">
        <table className="security-table">
          <thead>
            <tr><th>No.</th><th>Activo</th><th>Amenaza / vulnerabilidad</th><th>P</th><th>I</th><th>Inherente</th><th>Nivel</th><th>Tratamiento</th><th>Controles</th><th>Residual</th><th>Nivel residual</th><th></th></tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td>{record.id}</td>
                <td>{record.activo}</td>
                <td>{record.amenaza}</td>
                <td>{record.p}</td>
                <td>{record.i}</td>
                <td>{record.p * record.i}</td>
                <td>{riskLevel(record.p * record.i)}</td>
                <td>{record.tratamiento}</td>
                <td>{record.controles}</td>
                <td>{record.pr * record.ir}</td>
                <td>{riskLevel(record.pr * record.ir)}</td>
                <td className="sr-row-actions">
                  <button type="button" aria-label={`Editar riesgo ${record.id}`} onClick={() => edit(record)}><Pencil size={14} /></button>
                  <button type="button" aria-label={`Eliminar riesgo ${record.id}`} onClick={() => remove(record.id)}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function IncidentPanel() {
  const [records, setRecords] = useRecords(INCIDENT_KEY, INCIDENT_SEED)
  const [draft, setDraft] = useState(EMPTY_INCIDENT)
  const [editingId, setEditingId] = useState(null)

  const update = (name, value) => setDraft((previous) => ({ ...previous, [name]: value }))

  const save = (event) => {
    event.preventDefault()
    if (editingId) {
      setRecords((previous) => previous.map((record) => (record.id === editingId ? { ...draft, id: editingId } : record)))
    } else {
      setRecords((previous) => [...previous, { ...draft, id: nextId(previous) }])
    }
    setDraft(EMPTY_INCIDENT)
    setEditingId(null)
  }

  const edit = (record) => {
    setDraft({ ...record })
    setEditingId(record.id)
  }

  const remove = (id) => {
    if (window.confirm('¿Eliminar este incidente del registro?')) {
      setRecords((previous) => previous.filter((record) => record.id !== id))
    }
  }

  const exportCsv = () => downloadCsv('registro-incidentes-labconnect', [
    { label: 'No.', value: (row) => row.id },
    { label: 'Descripción del incidente', value: (row) => row.descripcion },
    { label: 'Fecha y hora ocurrencia', value: (row) => row.ocurrencia },
    { label: 'Fecha de solución', value: (row) => row.solucion || 'Pendiente' },
    { label: 'Activos afectados', value: (row) => row.activos },
    { label: 'Tipología del incidente', value: (row) => row.tipologia },
    { label: 'Amenaza', value: (row) => row.amenaza },
    { label: 'Impacto', value: (row) => row.impacto },
    { label: 'Urgencia', value: (row) => row.urgencia },
    { label: 'Criticidad del incidente', value: (row) => incidentCriticity(row.impacto, row.urgencia) },
    { label: 'Solución aplicada', value: (row) => row.solucionAplicada },
  ], records)

  return (
    <div className="sr-panel">
      <p className="sr-title">REGISTRO DE ANÁLISIS DE INCIDENTES DE SEGURIDAD DE INFORMACIÓN</p>
      <ClassificationMatrix />
      <form className="sr-form" onSubmit={save}>
        <label className="sr-wide">Descripción del incidente<input value={draft.descripcion} onChange={(e) => update('descripcion', e.target.value)} required /></label>
        <label>Fecha de ocurrencia<input type="date" value={draft.ocurrencia} onChange={(e) => update('ocurrencia', e.target.value)} required /></label>
        <label>Fecha de solución (vacío = pendiente)<input type="date" value={draft.solucion} onChange={(e) => update('solucion', e.target.value)} /></label>
        <label className="sr-wide">Activos afectados<input value={draft.activos} onChange={(e) => update('activos', e.target.value)} required /></label>
        <label className="sr-wide">Tipología del incidente<select value={draft.tipologia} onChange={(e) => update('tipologia', e.target.value)}>{TYPOLOGIES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Amenaza<input value={draft.amenaza} onChange={(e) => update('amenaza', e.target.value)} required /></label>
        <label>Impacto<select value={draft.impacto} onChange={(e) => update('impacto', e.target.value)}>{IMPACTS.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Urgencia<select value={draft.urgencia} onChange={(e) => update('urgencia', e.target.value)}>{URGENCIES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label className="sr-wide">Solución aplicada<input value={draft.solucionAplicada} onChange={(e) => update('solucionAplicada', e.target.value)} /></label>
        <p className="sr-preview">Criticidad calculada: <strong>{incidentCriticity(draft.impacto, draft.urgencia)}</strong></p>
        <div className="sr-actions">
          <button type="submit" className="sr-primary"><Save size={15} /> {editingId ? 'Guardar cambios' : 'Agregar incidente'}</button>
          {editingId ? <button type="button" onClick={() => { setDraft(EMPTY_INCIDENT); setEditingId(null) }}><X size={15} /> Cancelar</button> : null}
          <button type="button" onClick={exportCsv}><Download size={15} /> Exportar CSV</button>
        </div>
      </form>

      <div className="security-table-scroll" tabIndex={0} role="region" aria-label="Registro de incidentes">
        <table className="security-table">
          <thead>
            <tr><th>No.</th><th>Descripción</th><th>Ocurrencia</th><th>Solución</th><th>Tipología</th><th>Impacto</th><th>Urgencia</th><th>Criticidad</th><th>Solución aplicada</th><th></th></tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.id}>
                <td>{record.id}</td>
                <td>{record.descripcion}</td>
                <td>{record.ocurrencia}</td>
                <td>{record.solucion || 'Pendiente'}</td>
                <td>{record.tipologia}</td>
                <td>{record.impacto}</td>
                <td>{record.urgencia}</td>
                <td>{incidentCriticity(record.impacto, record.urgencia)}</td>
                <td>{record.solucionAplicada}</td>
                <td className="sr-row-actions">
                  <button type="button" aria-label={`Editar incidente ${record.id}`} onClick={() => edit(record)}><Pencil size={14} /></button>
                  <button type="button" aria-label={`Eliminar incidente ${record.id}`} onClick={() => remove(record.id)}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function SecurityRegistries() {
  const [view, setView] = useState('risks')
  return (
    <div className="sr-root">
      <div className="sr-switch" role="tablist" aria-label="Registros">
        <button type="button" role="tab" aria-selected={view === 'risks'} className={view === 'risks' ? 'is-active' : ''} onClick={() => setView('risks')}>Matriz de riesgos</button>
        <button type="button" role="tab" aria-selected={view === 'incidents'} className={view === 'incidents' ? 'is-active' : ''} onClick={() => setView('incidents')}>Registro de incidentes</button>
      </div>
      {view === 'risks' ? <RiskPanel /> : <IncidentPanel />}
    </div>
  )
}

export default SecurityRegistries
