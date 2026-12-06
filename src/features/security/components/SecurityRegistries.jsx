import { useEffect, useRef, useState } from 'react'
import { Download, Pencil, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react'
import { downloadCsv } from '../../../shared/utils/exportCsv'
import { hasAnyPermission } from '../../../shared/lib/permissions'
import {
  deleteIncidentRegisterEntry,
  deleteRiskMatrixEntry,
  listIncidentRegister,
  listRiskMatrix,
  saveIncidentRegisterEntry,
  saveRiskMatrixEntry,
} from '../services/securityService'
import './SecurityRegistries.css'

const ACCESS = {
  risks: { view: ['consultar_matriz_riesgos'], edit: ['gestionar_matriz_riesgos'] },
  incidents: { view: ['consultar_incidentes_seguridad'], edit: ['registrar_incidentes_seguridad'] },
}
const TREATMENTS = ['Aceptar', 'Reducir', 'Evitar', 'Compartir']
const CONTROL_TYPES = ['P', 'D', 'C']
const CONTROL_LEVELS = ['A', 'S', 'M']
const CONTROL_FREQUENCIES = ['D', 'S', 'M', 'A', 'PT']
const IMPACTS = ['Alto', 'Medio', 'Bajo']
const URGENCIES = ['Alta', 'Media', 'Baja']
const SCORES = [1, 2, 3, 4, 5]
const TYPOLOGIES = [
  '1. Pérdida de servicio', '2. Pérdida de equipo o instalaciones', '3. Sobrecargo o mal funcionamiento del sistema',
  '4. Errores humanos', '5. Incumplimiento de políticas o procedimientos', '6. Deficiencias de controles de seguridad física',
  '7. Cambios incontrolables en el sistema', '8. Mal funcionamiento del software', '9. Mal funcionamiento del hardware',
  '10. Código malicioso', '11. Denegación de servicio', '12. Errores resultantes de datos incompletos o no actualizados',
  '13. Violaciones en la confidencialidad e integridad de la información', '14. Mal uso de los sistemas de información',
  '15. Accesos no autorizados exitosos', '16. Intentos recurrentes y no recurrentes de acceso no autorizado',
  '17. Configuración débil en servidores', '18. Falla de componentes de Hw',
]

const EMPTY_RISK = {
  asset: '', threat: '', consequence: '', probability: 1, impact: 1, treatment: 'Reducir', controls: '',
  control_type: 'P', control_level: 'A', control_frequency: 'PT', residual_probability: 1, residual_impact: 1,
}
const EMPTY_INCIDENT = {
  description: '', occurred_at: '', resolved_at: '', affected_assets: '', typology: TYPOLOGIES[0],
  threat: '', impact: 'Medio', urgency: 'Media', solution_applied: '',
}
const RISK_FIELDS = Object.keys(EMPTY_RISK)
const INCIDENT_FIELDS = Object.keys(EMPTY_INCIDENT)

const CRITICALITY_TABLE = {
  Alto: { Alta: 'Crítico', Media: 'Crítico', Baja: 'Moderado' },
  Medio: { Alta: 'Crítico', Media: 'Moderado', Baja: 'Leve' },
  Bajo: { Alta: 'Moderado', Media: 'Leve', Baja: 'Leve' },
}

function riskLevel(score) {
  if (score <= 4) return 'Bajo'
  if (score <= 9) return 'Moderado'
  if (score <= 16) return 'Alto'
  return 'Extremo'
}

function incidentCriticity(impact, urgency) {
  return CRITICALITY_TABLE[impact]?.[urgency] || 'Leve'
}

function pick(source, keys) {
  return Object.fromEntries(keys.map((key) => [key, source[key]]))
}

function toRiskPayload(draft) {
  const payload = pick(draft, RISK_FIELDS)
  for (const key of ['probability', 'impact', 'residual_probability', 'residual_impact']) payload[key] = Number(payload[key])
  return payload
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

function useRegistry(loader, refreshKey) {
  const [records, setRecords] = useState([])
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)
  const [loaded, setLoaded] = useState('')
  const writeVersion = useRef(0)
  const requestKey = `${refreshKey}:${version}`

  useEffect(() => {
    const controller = new AbortController()
    const versionAtLoad = writeVersion.current
    loader({ signal: controller.signal })
      .then((items) => {
        if (controller.signal.aborted) return
        if (!Array.isArray(items)) throw new Error('El servidor no devolvió un listado válido.')
        if (writeVersion.current === versionAtLoad) setRecords(items)
        setError('')
      })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoaded(requestKey) })
    return () => controller.abort()
  }, [loader, requestKey])

  const reload = () => {
    setError('')
    setVersion((value) => value + 1)
  }
  const applyWrite = (update) => {
    writeVersion.current += 1
    setRecords(update)
  }
  return { records, applyWrite, loading: loaded !== requestKey, error, reload }
}

function RegistryStatus({ loading, error, onRetry, readOnly }) {
  return (
    <>
      {loading ? <p className="sr-status" role="status">Cargando registros…</p> : null}
      {error ? (
        <p className="sr-status is-error" role="alert">
          {error} <button type="button" className="sr-link" onClick={onRetry}><RefreshCw size={13} /> Reintentar</button>
        </p>
      ) : null}
      {readOnly ? <p className="sr-status">Tienes acceso de solo consulta. Para registrar o editar se necesita el permiso de gestión.</p> : null}
    </>
  )
}

function RiskPanel({ canEdit, refreshKey }) {
  const { records, applyWrite, loading, error, reload } = useRegistry(listRiskMatrix, refreshKey)
  const [draft, setDraft] = useState(EMPTY_RISK)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const firstField = useRef(null)
  useEffect(() => { if (formOpen) firstField.current?.focus() }, [formOpen, editingId])

  const update = (name, value) => setDraft((previous) => ({ ...previous, [name]: value }))
  const reset = () => { setDraft(EMPTY_RISK); setEditingId(null); setFormError(''); setFormOpen(false) }

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const saved = await saveRiskMatrixEntry(toRiskPayload(draft), editingId)
      applyWrite((previous) => (editingId
        ? previous.map((record) => (record.id === editingId ? saved : record))
        : [...previous, saved]))
      reset()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const edit = (record) => {
    setDraft(pick(record, RISK_FIELDS))
    setEditingId(record.id)
    setFormError('')
    setFormOpen(true)
  }

  const remove = async (id) => {
    if (!window.confirm('¿Eliminar este riesgo del registro?')) return
    setSaving(true)
    setFormError('')
    try {
      await deleteRiskMatrixEntry(id)
      applyWrite((previous) => previous.filter((record) => record.id !== id))
      if (editingId === id) reset()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const exportCsv = () => downloadCsv('matriz-riesgos-labconnect', [
    { label: 'No.', value: (row) => records.indexOf(row) + 1 },
    { label: 'Activo', value: (row) => row.asset },
    { label: 'Amenaza / vulnerabilidad', value: (row) => row.threat },
    { label: 'Consecuencia / riesgo', value: (row) => row.consequence },
    { label: 'P', value: (row) => row.probability },
    { label: 'I', value: (row) => row.impact },
    { label: 'Riesgo inherente', value: (row) => row.inherent_score },
    { label: 'Nivel', value: (row) => row.inherent_level },
    { label: 'Tratamiento', value: (row) => row.treatment },
    { label: 'Controles', value: (row) => row.controls },
    { label: 'Tipo', value: (row) => row.control_type },
    { label: 'Nivel control', value: (row) => row.control_level },
    { label: 'Frecuencia', value: (row) => row.control_frequency },
    { label: 'P residual', value: (row) => row.residual_probability },
    { label: 'I residual', value: (row) => row.residual_impact },
    { label: 'Riesgo residual', value: (row) => row.residual_score },
    { label: 'Nivel residual', value: (row) => row.residual_level },
    { label: 'Registrado por', value: (row) => row.created_by },
  ], records)

  const inherent = Number(draft.probability) * Number(draft.impact)
  const residual = Number(draft.residual_probability) * Number(draft.residual_impact)

  return (
    <div className="sr-panel">
      <div className="sr-toolbar">
        <h3>Matriz de riesgos</h3>
        <div className="sr-actions">
          <button type="button" onClick={exportCsv} disabled={!records.length}><Download size={15} /> Exportar CSV</button>
          {canEdit ? <button type="button" className="sr-primary" disabled={loading || saving || formOpen} onClick={() => { setFormError(''); setFormOpen(true) }}><Plus size={16} /> Nuevo riesgo</button> : null}
        </div>
      </div>
      <RegistryStatus loading={loading} error={error} onRetry={reload} readOnly={!canEdit} />
      {canEdit && formOpen ? (
        <form className="sr-form" onSubmit={save} aria-label={editingId ? 'Editar riesgo' : 'Nuevo riesgo'}>
          <label className="sr-wide">Activo de información<input ref={firstField} value={draft.asset} onChange={(e) => update('asset', e.target.value)} required minLength={2} maxLength={160} /></label>
          <label className="sr-wide">Amenaza / vulnerabilidad<input value={draft.threat} onChange={(e) => update('threat', e.target.value)} required minLength={2} maxLength={300} /></label>
          <label className="sr-wide">Consecuencia / riesgo<input value={draft.consequence} onChange={(e) => update('consequence', e.target.value)} required minLength={2} maxLength={400} /></label>
          <label>Probabilidad (P)<select value={draft.probability} onChange={(e) => update('probability', e.target.value)}>{SCORES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label>Impacto (I)<select value={draft.impact} onChange={(e) => update('impact', e.target.value)}>{SCORES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label>Tratamiento<select value={draft.treatment} onChange={(e) => update('treatment', e.target.value)}>{TREATMENTS.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="sr-wide">Controles a implementar<input value={draft.controls} onChange={(e) => update('controls', e.target.value)} maxLength={800} /></label>
          <label>Tipo de control<select value={draft.control_type} onChange={(e) => update('control_type', e.target.value)}>{CONTROL_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Nivel de control<select value={draft.control_level} onChange={(e) => update('control_level', e.target.value)}>{CONTROL_LEVELS.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Frecuencia<select value={draft.control_frequency} onChange={(e) => update('control_frequency', e.target.value)}>{CONTROL_FREQUENCIES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>P residual<select value={draft.residual_probability} onChange={(e) => update('residual_probability', e.target.value)}>{SCORES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <label>I residual<select value={draft.residual_impact} onChange={(e) => update('residual_impact', e.target.value)}>{SCORES.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          <p className="sr-preview">Riesgo inherente: <strong>{inherent}</strong> ({riskLevel(inherent)}) · Riesgo residual: <strong>{residual}</strong> ({riskLevel(residual)}). El servidor recalcula estos valores al guardar.</p>
          {formError ? <p className="sr-status is-error sr-wide-all" role="alert">{formError}</p> : null}
          <div className="sr-actions">
            <button type="submit" className="sr-primary" disabled={saving}><Save size={15} /> {saving ? 'Guardando…' : (editingId ? 'Guardar cambios' : 'Agregar riesgo')}</button>
            <button type="button" onClick={reset} disabled={saving}><X size={15} /> Cancelar</button>
          </div>
        </form>
      ) : null}
      {!formOpen && formError ? <p className="sr-status is-error" role="alert">{formError}</p> : null}

      <div className="security-table-scroll" tabIndex={0} role="region" aria-label="Matriz de riesgos">
        <table className="security-table">
          <thead>
            <tr><th>Activo y amenaza</th><th>Inherente</th><th>Residual</th><th>Tratamiento</th><th>Detalle</th>{canEdit ? <th>Acciones</th> : null}</tr>
          </thead>
          <tbody>
            {records.map((record, index) => (
              <tr key={record.id}>
                <td><strong>{record.asset}</strong><small>{record.threat}</small></td>
                <td><strong>{record.inherent_score}</strong><small>{record.inherent_level}</small></td>
                <td><strong>{record.residual_score}</strong><small>{record.residual_level}</small></td>
                <td>{record.treatment}</td>
                <td><details className="sr-record-details"><summary>Ver</summary>
                  <dl><dt>Consecuencia</dt><dd>{record.consequence}</dd><dt>Controles</dt><dd>{record.controls || 'Sin registrar'}</dd>
                    <dt>Tipo, nivel y frecuencia</dt><dd>{record.control_type} · {record.control_level} · {record.control_frequency}</dd>
                    <dt>Probabilidad e impacto</dt><dd>{record.probability} × {record.impact}</dd>
                    <dt>Probabilidad e impacto residuales</dt><dd>{record.residual_probability} × {record.residual_impact}</dd>
                    <dt>Registrado por</dt><dd>{record.created_by}</dd></dl>
                </details></td>
                {canEdit ? (
                  <td className="sr-row-actions">
                    <button type="button" disabled={saving || loading} aria-label={`Editar riesgo ${index + 1}`} onClick={() => edit(record)}><Pencil size={14} /></button>
                    <button type="button" disabled={saving || loading} aria-label={`Eliminar riesgo ${index + 1}`} onClick={() => remove(record.id)}><Trash2 size={14} /></button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !error && !records.length ? <p className="sr-status">Todavía no hay riesgos registrados.</p> : null}
      </div>
    </div>
  )
}

function IncidentPanel({ canEdit, refreshKey }) {
  const { records, applyWrite, loading, error, reload } = useRegistry(listIncidentRegister, refreshKey)
  const [draft, setDraft] = useState(EMPTY_INCIDENT)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const firstField = useRef(null)
  useEffect(() => { if (formOpen) firstField.current?.focus() }, [formOpen, editingId])

  const update = (name, value) => setDraft((previous) => ({ ...previous, [name]: value }))
  const reset = () => { setDraft(EMPTY_INCIDENT); setEditingId(null); setFormError(''); setFormOpen(false) }

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const saved = await saveIncidentRegisterEntry(pick(draft, INCIDENT_FIELDS), editingId)
      applyWrite((previous) => (editingId
        ? previous.map((record) => (record.id === editingId ? saved : record))
        : [...previous, saved]))
      reset()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const edit = (record) => {
    setDraft(pick(record, INCIDENT_FIELDS))
    setEditingId(record.id)
    setFormError('')
    setFormOpen(true)
  }

  const remove = async (id) => {
    if (!window.confirm('¿Eliminar este incidente del registro?')) return
    setSaving(true)
    setFormError('')
    try {
      await deleteIncidentRegisterEntry(id)
      applyWrite((previous) => previous.filter((record) => record.id !== id))
      if (editingId === id) reset()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const exportCsv = () => downloadCsv('registro-incidentes-labconnect', [
    { label: 'No.', value: (row) => records.indexOf(row) + 1 },
    { label: 'Descripción del incidente', value: (row) => row.description },
    { label: 'Fecha y hora ocurrencia', value: (row) => row.occurred_at },
    { label: 'Fecha de solución', value: (row) => row.resolved_at || 'Pendiente' },
    { label: 'Activos afectados', value: (row) => row.affected_assets },
    { label: 'Tipología del incidente', value: (row) => row.typology },
    { label: 'Amenaza', value: (row) => row.threat },
    { label: 'Impacto', value: (row) => row.impact },
    { label: 'Urgencia', value: (row) => row.urgency },
    { label: 'Criticidad del incidente', value: (row) => row.criticality },
    { label: 'Solución aplicada', value: (row) => row.solution_applied },
    { label: 'Registrado por', value: (row) => row.created_by },
  ], records)

  return (
    <div className="sr-panel">
      <div className="sr-toolbar">
        <details className="sr-record-details sr-matrix-details"><summary>Matriz de criticidad</summary><ClassificationMatrix /></details>
        <div className="sr-actions">
          <button type="button" onClick={exportCsv} disabled={!records.length}><Download size={15} /> Exportar CSV</button>
          {canEdit ? <button type="button" className="sr-primary" disabled={loading || saving || formOpen} onClick={() => { setFormError(''); setFormOpen(true) }}><Plus size={16} /> Nuevo incidente</button> : null}
        </div>
      </div>
      <RegistryStatus loading={loading} error={error} onRetry={reload} readOnly={!canEdit} />
      {canEdit && formOpen ? (
        <form className="sr-form" onSubmit={save} aria-label={editingId ? 'Editar incidente' : 'Nuevo incidente'}>
          <label className="sr-wide">Descripción del incidente<input ref={firstField} value={draft.description} onChange={(e) => update('description', e.target.value)} required minLength={3} maxLength={600} /></label>
          <label>Fecha de ocurrencia<input type="date" value={draft.occurred_at} onChange={(e) => update('occurred_at', e.target.value)} required /></label>
          <label>Fecha de solución (vacío = pendiente)<input type="date" value={draft.resolved_at} min={draft.occurred_at || undefined} onChange={(e) => update('resolved_at', e.target.value)} /></label>
          <label className="sr-wide">Activos afectados<input value={draft.affected_assets} onChange={(e) => update('affected_assets', e.target.value)} required minLength={2} maxLength={300} /></label>
          <label className="sr-wide">Tipología del incidente<select value={draft.typology} onChange={(e) => update('typology', e.target.value)}>{TYPOLOGIES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Amenaza<input value={draft.threat} onChange={(e) => update('threat', e.target.value)} required minLength={2} maxLength={300} /></label>
          <label>Impacto<select value={draft.impact} onChange={(e) => update('impact', e.target.value)}>{IMPACTS.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>Urgencia<select value={draft.urgency} onChange={(e) => update('urgency', e.target.value)}>{URGENCIES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="sr-wide">Solución aplicada<input value={draft.solution_applied} onChange={(e) => update('solution_applied', e.target.value)} maxLength={800} /></label>
          <p className="sr-preview">Criticidad calculada: <strong>{incidentCriticity(draft.impact, draft.urgency)}</strong>. El servidor la recalcula al guardar.</p>
          {formError ? <p className="sr-status is-error sr-wide-all" role="alert">{formError}</p> : null}
          <div className="sr-actions">
            <button type="submit" className="sr-primary" disabled={saving}><Save size={15} /> {saving ? 'Guardando…' : (editingId ? 'Guardar cambios' : 'Agregar incidente')}</button>
            <button type="button" onClick={reset} disabled={saving}><X size={15} /> Cancelar</button>
          </div>
        </form>
      ) : null}
      {!formOpen && formError ? <p className="sr-status is-error" role="alert">{formError}</p> : null}

      <div className="security-table-scroll" tabIndex={0} role="region" aria-label="Registro de incidentes">
        <table className="security-table">
          <thead>
            <tr><th>Incidente</th><th>Ocurrencia</th><th>Criticidad</th><th>Fecha de solución</th><th>Detalle</th>{canEdit ? <th>Acciones</th> : null}</tr>
          </thead>
          <tbody>
            {records.map((record, index) => (
              <tr key={record.id}>
                <td><strong>{record.description}</strong><small>{record.typology}</small></td>
                <td>{record.occurred_at}</td>
                <td>{record.criticality}</td>
                <td>{record.resolved_at || 'Pendiente'}</td>
                <td><details className="sr-record-details"><summary>Ver</summary>
                  <dl><dt>Activos afectados</dt><dd>{record.affected_assets}</dd><dt>Amenaza</dt><dd>{record.threat}</dd>
                    <dt>Impacto y urgencia</dt><dd>{record.impact} · {record.urgency}</dd>
                    <dt>Solución aplicada</dt><dd>{record.solution_applied || 'Sin registrar'}</dd><dt>Registrado por</dt><dd>{record.created_by}</dd></dl>
                </details></td>
                {canEdit ? (
                  <td className="sr-row-actions">
                    <button type="button" disabled={saving || loading} aria-label={`Editar incidente ${index + 1}`} onClick={() => edit(record)}><Pencil size={14} /></button>
                    <button type="button" disabled={saving || loading} aria-label={`Eliminar incidente ${index + 1}`} onClick={() => remove(record.id)}><Trash2 size={14} /></button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !error && !records.length ? <p className="sr-status">Todavía no hay incidentes registrados.</p> : null}
      </div>
    </div>
  )
}

function SecurityRegistries({ user, registry, refreshKey = 0 }) {
  const views = [
    { id: 'risks', label: 'Matriz de riesgos', ...ACCESS.risks },
    { id: 'incidents', label: 'Registro de incidentes', ...ACCESS.incidents },
  ].filter((entry) => (!registry || entry.id === registry) && hasAnyPermission(user, entry.view))
  const [selected, setSelected] = useState('risks')

  if (!views.length) {
    return <p className="sr-status" role="status">No tienes permiso para consultar la matriz de riesgos ni el registro de incidentes.</p>
  }
  const active = views.find((entry) => entry.id === selected) || views[0]
  const canEdit = hasAnyPermission(user, active.edit)

  return (
    <div className="sr-root">
      {views.length > 1 ? <div className="sr-switch" role="tablist" aria-label="Registros">
        {views.map((entry) => (
          <button key={entry.id} type="button" role="tab" aria-selected={active.id === entry.id} className={active.id === entry.id ? 'is-active' : ''} onClick={() => setSelected(entry.id)}>{entry.label}</button>
        ))}
      </div> : null}
      {active.id === 'risks' ? <RiskPanel canEdit={canEdit} refreshKey={refreshKey} /> : <IncidentPanel canEdit={canEdit} refreshKey={refreshKey} />}
    </div>
  )
}

export default SecurityRegistries
