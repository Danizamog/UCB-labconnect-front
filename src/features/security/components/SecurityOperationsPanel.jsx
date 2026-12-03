import { useCallback, useEffect, useMemo, useState } from 'react'
import { Eye, Pencil, Plus, RefreshCw, X } from 'lucide-react'
import { hasAnyPermission } from '../../../shared/lib/permissions'
import {
  createVulnerabilityScan,
  getRiskAssessment,
  getSecurityIncident,
  getVulnerabilityScan,
  listRiskAssessments,
  listSecurityIncidents,
  listVulnerabilityScans,
  saveRiskAssessment,
  saveSecurityIncident,
} from '../services/securityService'

const ACCESS = {
  risks: {
    view: ['consultar_riesgos_seguridad', 'consultar_matriz_riesgos'],
    edit: ['gestionar_riesgos_seguridad', 'gestionar_matriz_riesgos'],
  },
  scans: {
    view: ['consultar_escaneos_vulnerabilidades'],
    edit: ['registrar_escaneos_vulnerabilidades'],
  },
  incidents: {
    view: ['consultar_incidentes_seguridad'],
    edit: ['gestionar_incidentes_seguridad', 'registrar_incidentes_seguridad'],
  },
}

const newControl = () => ({ description: '', type: 'P', level: 'M', frequency: '', status: '' })
const newFinding = () => ({ title: '', description: '', severity: 'media', affected_asset: '', remediation: '', vulnerability_id: '', evidence: '' })
const newRisk = () => ({
  asset: '', threat_vulnerability: '', consequences: '', probability: '1', impact: '1',
  treatment: 'reducir', controls: [newControl()], residual_probability: '', residual_impact: '',
  status: '', evidence: '',
})
const newScan = () => ({
  application: '', scanner: '', scanned_at: '', report_reference: '', report_sha256: '',
  previous_scan_id: '', findings: [newFinding()],
})
const newIncident = () => ({
  description: '', occurred_at: '', resolved_at: '', affected_assets: '',
  incident_type: '', threat: '', impact: 'medio', urgency: 'media',
  solution_applied: '', status: 'abierto', evidence: '',
})

const unwrapItems = (data) => Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
const toIso = (value) => value ? new Date(value).toISOString() : ''
const fromIso = (value) => value ? String(value).slice(0, 16) : ''
const listField = (value) => Array.isArray(value) ? value.join('\n') : ''
const scoreLevel = (score) => {
  if (score <= 4) return 'Bajo'
  if (score <= 9) return 'Moderado'
  if (score <= 16) return 'Alto'
  return 'Crítico'
}
const severityLabel = (value) => ({
  critica: 'Crítica', crítica: 'Crítica', alta: 'Alta', media: 'Media', baja: 'Baja', informativa: 'Informativa',
})[String(value || '').toLowerCase()] || value || 'Sin clasificar'

function toRiskForm(record = {}) {
  return {
    ...newRisk(),
    ...record,
    probability: String(record.probability ?? 1),
    impact: String(record.impact ?? 1),
    residual_probability: record.residual_probability == null ? '' : String(record.residual_probability),
    residual_impact: record.residual_impact == null ? '' : String(record.residual_impact),
    controls: Array.isArray(record.controls) && record.controls.length ? record.controls : [newControl()],
  }
}
function toScanForm(record = {}) {
  return {
    ...newScan(),
    ...record,
    scanned_at: fromIso(record.scanned_at),
    findings: Array.isArray(record.findings) && record.findings.length ? record.findings : [newFinding()],
  }
}
function toIncidentForm(record = {}) {
  return {
    ...newIncident(),
    ...record,
    occurred_at: fromIso(record.occurred_at),
    resolved_at: fromIso(record.resolved_at),
    affected_assets: listField(record.affected_assets),
    evidence: listField(record.evidence),
  }
}

function RiskSummary({ record }) {
  const inherentScore = record.inherent_score ?? record.inherent_risk_score
  const residualScore = record.residual_score ?? record.residual_risk_score
  return <dl className="security-risk-scores">
    <div><dt>Riesgo inherente</dt><dd>{inherentScore ?? '—'} · {record.inherent_level || record.inherent_risk_level || 'Sin nivel'}</dd></div>
    <div><dt>Riesgo residual</dt><dd>{residualScore ?? '—'} · {record.residual_level || record.residual_risk_level || 'Sin nivel'}</dd></div>
  </dl>
}

export default function SecurityOperationsPanel({ kind, user, enabled }) {
  const [records, setRecords] = useState([])
  const [previousScans, setPreviousScans] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState('')
  const [detail, setDetail] = useState(null)
  const [statusFilter, setStatusFilter] = useState('abierto')
  const [page, setPage] = useState(1)
  const canEdit = hasAnyPermission(user, ACCESS[kind].edit)
  const canView = hasAnyPermission(user, ACCESS[kind].view)

  const loadRecords = useCallback(async () => {
    if (!enabled || !canView) return
    setLoading(true)
    setError('')
    try {
      const filters = { page, per_page: 100 }
      if (kind === 'incidents' && statusFilter) filters.status = statusFilter
      const load = kind === 'risks' ? listRiskAssessments : kind === 'scans' ? listVulnerabilityScans : listSecurityIncidents
      const result = await load(filters)
      setRecords(unwrapItems(result))
      if (kind === 'scans') setPreviousScans(unwrapItems(result))
    } catch (requestError) {
      setError(requestError.message || 'No se pudieron cargar los registros.')
    } finally {
      setLoading(false)
    }
  }, [canView, enabled, kind, page, statusFilter])

  useEffect(() => { loadRecords() }, [loadRecords])

  const beginCreate = () => {
    setEditingId('')
    setForm(kind === 'risks' ? newRisk() : kind === 'scans' ? newScan() : newIncident())
    setError('')
    setNotice('')
  }
  const beginEdit = async (record) => {
    setError('')
    try {
      const loadDetail = kind === 'risks' ? getRiskAssessment : kind === 'scans' ? getVulnerabilityScan : getSecurityIncident
      const loaded = await loadDetail(record.id)
      setDetail(null)
      setEditingId(record.id)
      setForm(kind === 'risks' ? toRiskForm(loaded) : kind === 'scans' ? toScanForm(loaded) : toIncidentForm(loaded))
    } catch (requestError) {
      setError(requestError.message || 'No se pudo abrir el registro para editar.')
    }
  }
  const showDetail = async (record) => {
    setError('')
    try {
      const loadDetail = kind === 'risks' ? getRiskAssessment : kind === 'scans' ? getVulnerabilityScan : getSecurityIncident
      setDetail(await loadDetail(record.id))
    } catch (requestError) {
      setError(requestError.message || 'No se pudo cargar el detalle.')
    }
  }

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const updateRow = (key, index, field, value) => setForm((current) => ({
    ...current,
    [key]: current[key].map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row),
  }))
  const addRow = (key, create) => setForm((current) => ({ ...current, [key]: [...current[key], create()] }))
  const removeRow = (key, index) => setForm((current) => ({ ...current, [key]: current[key].filter((_, rowIndex) => rowIndex !== index) }))

  const submit = async (event) => {
    event.preventDefault()
    if (!canEdit || saving) return
    setError('')
    setNotice('')
    setSaving(true)
    try {
      let payload
      if (kind === 'risks') {
        const probability = Number(form.probability)
        const impact = Number(form.impact)
        const residualProvided = Boolean(form.residual_probability || form.residual_impact)
        if (!form.asset.trim() || !form.threat_vulnerability.trim()) throw new Error('Completa el activo y la amenaza o vulnerabilidad.')
        if (![probability, impact].every((value) => Number.isInteger(value) && value >= 1 && value <= 5)) throw new Error('Probabilidad e impacto deben estar entre 1 y 5.')
        if (Boolean(form.residual_probability) !== Boolean(form.residual_impact)) throw new Error('La probabilidad y el impacto residual deben informarse juntos o dejarse vacíos.')
        if (residualProvided && ![Number(form.residual_probability), Number(form.residual_impact)].every((value) => Number.isInteger(value) && value >= 1 && value <= 5)) throw new Error('Los valores residuales deben estar entre 1 y 5.')
        payload = {
          ...form,
          asset: form.asset.trim(),
          threat_vulnerability: form.threat_vulnerability.trim(),
          consequences: form.consequences.trim(),
          probability,
          impact,
          residual_probability: residualProvided ? Number(form.residual_probability) : null,
          residual_impact: residualProvided ? Number(form.residual_impact) : null,
          controls: form.controls.filter((item) => item.description.trim()).map((item) => ({ ...item, description: item.description.trim() })),
        }
      } else if (kind === 'scans') {
        if (!form.application.trim() || !form.scanner.trim() || !form.scanned_at) throw new Error('Completa aplicación, escáner y fecha del escaneo.')
        payload = {
          application: form.application.trim(),
          scanner: form.scanner.trim(),
          scanned_at: toIso(form.scanned_at),
          report_reference: form.report_reference.trim(),
          ...(form.report_sha256.trim() ? { report_sha256: form.report_sha256.trim() } : {}),
          ...(form.previous_scan_id ? { previous_scan_id: form.previous_scan_id } : {}),
          findings: form.findings.filter((item) => item.title.trim()).map((item) => ({ ...item, title: item.title.trim() })),
        }
      } else {
        if (!form.description.trim() || !form.occurred_at) throw new Error('Completa la descripción y la fecha de ocurrencia.')
        if (form.status === 'resuelto' && (!form.resolved_at || !form.solution_applied.trim())) throw new Error('Para resolver el incidente, registra fecha de resolución y solución aplicada.')
        payload = {
          ...form,
          description: form.description.trim(),
          occurred_at: toIso(form.occurred_at),
          resolved_at: toIso(form.resolved_at) || null,
          affected_assets: form.affected_assets.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
          evidence: form.evidence.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
        }
      }
      const response = kind === 'risks'
        ? await saveRiskAssessment(payload, editingId)
        : kind === 'scans'
          ? await createVulnerabilityScan(payload)
          : await saveSecurityIncident(payload, editingId)
      setForm(null)
      setEditingId('')
      setNotice(kind === 'scans' ? `Escaneo registrado. Hallazgos resueltos: ${response?.resolved_count ?? 0}.` : 'El registro se guardó correctamente.')
      if (response) setDetail(response)
      await loadRecords()
    } catch (requestError) {
      setError(requestError.message || 'No se pudo guardar el registro.')
    } finally {
      setSaving(false)
    }
  }

  const scores = useMemo(() => {
    if (kind !== 'risks' || !form) return null
    const inherent = Number(form.probability) * Number(form.impact)
    const residual = form.residual_probability && form.residual_impact
      ? Number(form.residual_probability) * Number(form.residual_impact)
      : null
    return { inherent: Number.isFinite(inherent) ? inherent : null, residual }
  }, [form, kind])

  if (!canView) return <p className="security-access-note" role="status">No tienes permiso para consultar esta sección.</p>

  return <section className="security-management" aria-label={`${kind} de seguridad`}>
    <div className="security-management-toolbar">
      {kind === 'incidents' ? <label className="security-management-filter">Estado
        <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}>
          <option value="">Todos</option><option value="abierto">Abierto</option><option value="en_progreso">En progreso</option><option value="resuelto">Resuelto</option>
        </select>
      </label> : null}
      {canEdit ? <button type="button" className="security-button is-primary" onClick={beginCreate}><Plus size={15} />{kind === 'scans' ? 'Registrar escaneo' : kind === 'incidents' ? 'Registrar incidente' : 'Nueva evaluación'}</button> : null}
      <button type="button" className="security-button" disabled={loading} onClick={loadRecords}><RefreshCw size={15} className={loading ? 'security-spin' : ''} />Actualizar</button>
    </div>
    {error ? <p className="security-alert is-error" role="alert">{error}</p> : null}
    {notice ? <p className="security-alert is-success" role="status">{notice}</p> : null}
    {loading && !records.length ? <p className="security-empty" role="status">Cargando registros…</p> : null}
    {!loading && !records.length ? <p className="security-empty" role="status">No hay registros para mostrar.</p> : null}
    {records.length ? <div className="security-table-scroll" tabIndex={0} role="region" aria-label="Registros de seguridad">
      <table className="security-table security-management-table">
        <thead><tr>{kind === 'risks'
          ? <><th>Activo</th><th>Amenaza / vulnerabilidad</th><th>Riesgo</th><th>Estado</th></>
          : kind === 'scans'
            ? <><th>Aplicación</th><th>Escáner / fecha</th><th>Hallazgos</th><th>Verificación</th></>
            : <><th>Incidente</th><th>Ocurrencia</th><th>Criticidad</th><th>Estado</th></>}
          <th>Acciones</th></tr></thead>
        <tbody>{records.map((record, index) => <tr key={record.id || index}>
          {kind === 'risks' ? <>
            <td><strong>{record.asset || 'Activo sin nombre'}</strong></td>
            <td>{record.threat_vulnerability || '—'}</td>
            <td><RiskSummary record={record} /></td>
            <td>{record.status || '—'}</td>
          </> : kind === 'scans' ? <>
            <td><strong>{record.application || 'Aplicación'}</strong><small>{record.report_reference || 'Sin referencia de reporte'}</small></td>
            <td>{record.scanner || '—'}<small>{record.scanned_at ? new Date(record.scanned_at).toLocaleString('es-BO') : 'Sin fecha'}</small></td>
            <td>{record.findings?.length ?? record.findings_count ?? 0}</td>
            <td>{record.resolved_count ?? 0} resueltos</td>
          </> : <>
            <td><strong>{record.description || 'Incidente'}</strong><small>{record.incident_type || record.threat || 'Sin tipo registrado'}</small></td>
            <td>{record.occurred_at ? new Date(record.occurred_at).toLocaleString('es-BO') : '—'}</td>
            <td>{record.criticality || record.criticidad || '—'}</td>
            <td>{record.status || '—'}</td>
          </>}
          <td className="security-management-actions">
            <button type="button" className="security-detail-button" onClick={() => showDetail(record)}><Eye size={14} /> Ver</button>
            {canEdit && kind !== 'scans' ? <button type="button" className="security-detail-button" onClick={() => beginEdit(record)}><Pencil size={14} /> Editar</button> : null}
          </td>
        </tr>)}</tbody>
      </table>
    </div> : null}
    {records.length >= 100 ? <div className="security-record-pagination"><span>Página {page}</span><button type="button" disabled={loading || page <= 1} onClick={() => setPage((value) => value - 1)}>Anterior</button><button type="button" disabled={loading || records.length < 100} onClick={() => setPage((value) => value + 1)}>Siguiente</button></div> : null}

    {form ? <form className="security-management-form" onSubmit={submit}>
      <div className="security-management-form-head"><h3>{editingId ? 'Actualizar registro' : kind === 'risks' ? 'Nueva evaluación de riesgo' : kind === 'scans' ? 'Registrar evidencia de escaneo' : 'Nuevo incidente'}</h3><button type="button" aria-label="Cerrar formulario" onClick={() => setForm(null)}><X size={17} /></button></div>
      {kind === 'risks' ? <RiskForm form={form} updateForm={updateForm} updateRow={updateRow} addRow={addRow} removeRow={removeRow} scores={scores} /> : null}
      {kind === 'scans' ? <ScanForm form={form} updateForm={updateForm} updateRow={updateRow} addRow={addRow} removeRow={removeRow} previousScans={previousScans} /> : null}
      {kind === 'incidents' ? <IncidentForm form={form} updateForm={updateForm} /> : null}
      <div className="security-management-actions"><button type="button" className="security-button" onClick={() => setForm(null)}>Cancelar</button><button type="submit" className="security-button is-primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button></div>
    </form> : null}
    {detail ? <div className="security-management-detail" role="region" aria-label="Detalle del registro">
      <div className="security-management-form-head"><h3>Detalle del registro</h3><button type="button" aria-label="Cerrar detalle" onClick={() => setDetail(null)}><X size={17} /></button></div>
      {kind === 'risks' ? <><RiskSummary record={detail} /><RecordFields record={detail} exclude={['controls', 'inherent_score', 'inherent_risk_score', 'inherent_level', 'inherent_risk_level', 'residual_score', 'residual_risk_score', 'residual_level', 'residual_risk_level']} />{Array.isArray(detail.controls) ? <div className="security-detail-list"><h4>Controles</h4>{detail.controls.map((control, index) => <article key={control.id || index}><strong>{control.description || 'Control'}</strong><p>{[control.type, control.level, control.frequency, control.status].filter(Boolean).join(' · ')}</p></article>)}</div> : null}</> : null}
      {kind === 'scans' ? <>
        <p><strong>Hallazgos resueltos:</strong> {detail.resolved_count ?? 0}</p>
        {Array.isArray(detail.verification_results) ? <ul className="security-verification-results">{detail.verification_results.map((item, index) => <li key={item.id || item.vulnerability_id || index}><strong>{item.title || item.vulnerability_id || 'Hallazgo'}</strong><span>{item.status || item.result || (item.is_resolved ? 'resuelta' : 'sigue_presente')}</span></li>)}</ul> : null}
        <RecordFields record={detail} exclude={['findings', 'verification_results']} />
        {Array.isArray(detail.findings) ? <div className="security-detail-list"><h4>Hallazgos</h4>{detail.findings.map((item, index) => <article key={item.id || index}><strong>{item.title || 'Hallazgo sin título'}</strong><p>{severityLabel(item.severity)} · {item.affected_asset || 'Activo no indicado'}</p><p>{item.description || ''}</p></article>)}</div> : null}
      </> : null}
      {kind === 'incidents' ? <RecordFields record={detail} /> : null}
    </div> : null}
  </section>
}

function TextField({ label, value, onChange, required = false, type = 'text', min, max, ...props }) {
  return <label className="security-management-field"><span>{label}</span><input type={type} value={value ?? ''} required={required} min={min} max={max} onChange={(event) => onChange(event.target.value)} {...props} /></label>
}
function TextAreaField({ label, value, onChange, rows = 3, required = false }) {
  return <label className="security-management-field"><span>{label}</span><textarea rows={rows} value={value ?? ''} required={required} onChange={(event) => onChange(event.target.value)} /></label>
}
function SelectField({ label, value, options, onChange, required = false }) {
  return <label className="security-management-field"><span>{label}</span><select value={value ?? ''} required={required} onChange={(event) => onChange(event.target.value)}>{options.map(([key, title]) => <option value={key} key={key}>{title}</option>)}</select></label>
}
function RiskForm({ form, updateForm, updateRow, addRow, removeRow, scores }) {
  return <>
    <div className="security-management-grid">
      <TextField label="Activo" value={form.asset} required onChange={(value) => updateForm('asset', value)} />
      <TextField label="Amenaza / vulnerabilidad" value={form.threat_vulnerability} required onChange={(value) => updateForm('threat_vulnerability', value)} />
      <TextAreaField label="Consecuencias" value={form.consequences} onChange={(value) => updateForm('consequences', value)} />
      <TextField label="Probabilidad (1–5)" type="number" min="1" max="5" value={form.probability} required onChange={(value) => updateForm('probability', value)} />
      <TextField label="Impacto (1–5)" type="number" min="1" max="5" value={form.impact} required onChange={(value) => updateForm('impact', value)} />
      <SelectField label="Tratamiento" value={form.treatment} options={['reducir', 'evitar', 'transferir', 'aceptar'].map((value) => [value, value])} onChange={(value) => updateForm('treatment', value)} />
      <TextField label="Probabilidad residual (1–5)" type="number" min="1" max="5" value={form.residual_probability} onChange={(value) => updateForm('residual_probability', value)} />
      <TextField label="Impacto residual (1–5)" type="number" min="1" max="5" value={form.residual_impact} onChange={(value) => updateForm('residual_impact', value)} />
      <TextField label="Estado" value={form.status} onChange={(value) => updateForm('status', value)} />
      <TextField label="Evidencia / referencia" value={form.evidence} onChange={(value) => updateForm('evidence', value)} />
    </div>
    {scores ? <p className="security-score-preview">Vista previa: inherente {scores.inherent ?? '—'} ({scores.inherent ? scoreLevel(scores.inherent) : '—'}){scores.residual ? ` · residual ${scores.residual} (${scoreLevel(scores.residual)})` : ''}. El backend determina los valores oficiales.</p> : null}
    <div className="security-management-subform"><div className="security-management-form-head"><h4>Controles</h4><button type="button" className="security-detail-button" onClick={() => addRow('controls', newControl)}><Plus size={14} /> Añadir control</button></div>
      {form.controls.map((control, index) => <div className="security-control-row" key={`control-${index}`}>
        <TextField label="Descripción" value={control.description} onChange={(value) => updateRow('controls', index, 'description', value)} />
        <TextField label="Tipo (P, D, C, I)" value={control.type} onChange={(value) => updateRow('controls', index, 'type', value)} />
        <SelectField label="Nivel" value={control.level} options={['A', 'M', 'S'].map((value) => [value, value])} onChange={(value) => updateRow('controls', index, 'level', value)} />
        <TextField label="Frecuencia" placeholder="PT, Pe, Ms…" value={control.frequency} onChange={(value) => updateRow('controls', index, 'frequency', value)} />
        <TextField label="Estado" value={control.status} onChange={(value) => updateRow('controls', index, 'status', value)} />
        {form.controls.length > 1 ? <button type="button" className="security-detail-button" onClick={() => removeRow('controls', index)}>Quitar</button> : null}
      </div>)}
    </div>
  </>
}
function ScanForm({ form, updateForm, updateRow, addRow, removeRow, previousScans }) {
  return <>
    <p className="security-query-cutoff">Registra la referencia y el hash del reporte ZAP ejecutado por CI. Los escaneos se generan automáticamente y este registro conserva su trazabilidad.</p>
    <div className="security-management-grid">
      <TextField label="Aplicación" value={form.application} required onChange={(value) => updateForm('application', value)} />
      <TextField label="Escáner" value={form.scanner} required onChange={(value) => updateForm('scanner', value)} />
      <TextField label="Fecha del escaneo" type="datetime-local" value={form.scanned_at} required onChange={(value) => updateForm('scanned_at', value)} />
      <TextField label="Referencia del reporte" value={form.report_reference} required onChange={(value) => updateForm('report_reference', value)} />
      <TextField label="Hash SHA-256 (opcional)" value={form.report_sha256} maxLength="64" pattern="[A-Fa-f0-9]{64}" onChange={(value) => updateForm('report_sha256', value)} />
      <SelectField label="Escaneo anterior para verificar correcciones" value={form.previous_scan_id} options={[['', 'Sin verificación anterior'], ...previousScans.map((scan) => [scan.id, `${scan.application || 'Aplicación'} · ${scan.scanned_at || scan.id}`])]} onChange={(value) => updateForm('previous_scan_id', value)} />
    </div>
    <div className="security-management-subform"><div className="security-management-form-head"><h4>Hallazgos</h4><button type="button" className="security-detail-button" onClick={() => addRow('findings', newFinding)}><Plus size={14} /> Añadir hallazgo</button></div>
      {form.findings.map((finding, index) => <div className="security-finding-row" key={`finding-${index}`}>
        <TextField label="Título" value={finding.title} onChange={(value) => updateRow('findings', index, 'title', value)} />
        <SelectField label="Severidad" value={finding.severity} options={['critica', 'alta', 'media', 'baja', 'informativa'].map((value) => [value, severityLabel(value)])} onChange={(value) => updateRow('findings', index, 'severity', value)} />
        <TextField label="Activo afectado" value={finding.affected_asset} onChange={(value) => updateRow('findings', index, 'affected_asset', value)} />
        <TextField label="ID de vulnerabilidad" value={finding.vulnerability_id} onChange={(value) => updateRow('findings', index, 'vulnerability_id', value)} />
        <TextAreaField label="Descripción" value={finding.description} onChange={(value) => updateRow('findings', index, 'description', value)} />
        <TextAreaField label="Remediación" value={finding.remediation} onChange={(value) => updateRow('findings', index, 'remediation', value)} />
        <TextField label="Evidencia / referencia" value={finding.evidence} onChange={(value) => updateRow('findings', index, 'evidence', value)} />
        {form.findings.length > 1 ? <button type="button" className="security-detail-button" onClick={() => removeRow('findings', index)}>Quitar hallazgo</button> : null}
      </div>)}
    </div>
  </>
}
function IncidentForm({ form, updateForm }) {
  return <div className="security-management-grid">
    <TextAreaField label="Descripción" value={form.description} required onChange={(value) => updateForm('description', value)} />
    <TextField label="Fecha de ocurrencia" type="datetime-local" value={form.occurred_at} required onChange={(value) => updateForm('occurred_at', value)} />
    <TextField label="Fecha de solución" type="datetime-local" value={form.resolved_at} onChange={(value) => updateForm('resolved_at', value)} />
    <TextAreaField label="Activos afectados (uno por línea)" value={form.affected_assets} onChange={(value) => updateForm('affected_assets', value)} />
    <TextField label="Tipo de incidente" value={form.incident_type} onChange={(value) => updateForm('incident_type', value)} />
    <TextField label="Amenaza" value={form.threat} onChange={(value) => updateForm('threat', value)} />
    <SelectField label="Impacto" value={form.impact} options={['bajo', 'medio', 'alto'].map((value) => [value, value])} onChange={(value) => updateForm('impact', value)} />
    <SelectField label="Urgencia" value={form.urgency} options={['baja', 'media', 'alta'].map((value) => [value, value])} onChange={(value) => updateForm('urgency', value)} />
    <SelectField label="Estado" value={form.status} options={['abierto', 'en_progreso', 'resuelto'].map((value) => [value, value.replace('_', ' ')])} onChange={(value) => updateForm('status', value)} />
    <TextAreaField label="Solución aplicada" value={form.solution_applied} onChange={(value) => updateForm('solution_applied', value)} />
    <TextAreaField label="Referencias de evidencia (una por línea)" value={form.evidence} onChange={(value) => updateForm('evidence', value)} />
  </div>
}
function RecordFields({ record, exclude = [] }) {
  const fields = Object.entries(record || {}).filter(([key, value]) => !exclude.includes(key) && value != null && (typeof value !== 'object' || Array.isArray(value)))
  return <dl className="security-detail-facts">{fields.map(([key, value]) => <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{Array.isArray(value) ? value.join(', ') : String(value)}</dd></div>)}</dl>
}
