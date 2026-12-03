// @vitest-environment jsdom
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SecurityOperationsPanel from './SecurityOperationsPanel'
import {
  createVulnerabilityScan,
  listRiskAssessments,
  listSecurityIncidents,
  listVulnerabilityScans,
  saveRiskAssessment,
  saveSecurityIncident,
} from '../services/securityService'

vi.mock('../services/securityService', () => ({
  createVulnerabilityScan: vi.fn(),
  getRiskAssessment: vi.fn(),
  getSecurityIncident: vi.fn(),
  getVulnerabilityScan: vi.fn(),
  listRiskAssessments: vi.fn(),
  listSecurityIncidents: vi.fn(),
  listVulnerabilityScans: vi.fn(),
  saveRiskAssessment: vi.fn(),
  saveSecurityIncident: vi.fn(),
}))

const riskUser = { permissions: ['consultar_riesgos_seguridad', 'gestionar_riesgos_seguridad'] }
const incidentUser = { permissions: ['consultar_incidentes_seguridad', 'gestionar_incidentes_seguridad'] }
const scanUser = { permissions: ['consultar_escaneos_vulnerabilidades', 'registrar_escaneos_vulnerabilidades'] }

beforeEach(() => {
  vi.resetAllMocks()
  listRiskAssessments.mockResolvedValue([])
  listSecurityIncidents.mockResolvedValue([])
  listVulnerabilityScans.mockResolvedValue([])
})

afterEach(cleanup)

describe('SecurityOperationsPanel', () => {
  it('hides modifying actions when the user has read-only access', async () => {
    render(createElement(SecurityOperationsPanel, {
      kind: 'risks',
      user: { permissions: ['consultar_riesgos_seguridad'] },
      enabled: true,
    }))

    expect(await screen.findByText('No hay registros para mostrar.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Nueva evaluación/ })).toBeNull()
    expect(listRiskAssessments).toHaveBeenCalledWith({ page: 1, per_page: 100 })
  })

  it('rejects a risk with only one residual value', async () => {
    const user = userEvent.setup()
    render(createElement(SecurityOperationsPanel, { kind: 'risks', user: riskUser, enabled: true }))
    await screen.findByText('No hay registros para mostrar.')
    await user.click(screen.getByRole('button', { name: /Nueva evaluación/ }))
    await user.type(screen.getByLabelText('Activo'), 'Portal')
    await user.type(screen.getByLabelText('Amenaza / vulnerabilidad'), 'Acceso indebido')
    await user.type(screen.getByLabelText('Probabilidad residual (1–5)'), '3')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect((await screen.findByRole('alert')).textContent).toContain('deben informarse juntos')
    expect(saveRiskAssessment).not.toHaveBeenCalled()
  })

  it('shows backend risk scores rather than replacing them with a preview', async () => {
    const user = userEvent.setup()
    saveRiskAssessment.mockResolvedValue({
      id: 'risk-1',
      inherent_score: 20,
      inherent_level: 'Crítico',
      residual_score: 4,
      residual_level: 'Bajo',
    })
    render(createElement(SecurityOperationsPanel, { kind: 'risks', user: riskUser, enabled: true }))
    await screen.findByText('No hay registros para mostrar.')
    await user.click(screen.getByRole('button', { name: /Nueva evaluación/ }))
    await user.type(screen.getByLabelText('Activo'), 'Portal')
    await user.type(screen.getByLabelText('Amenaza / vulnerabilidad'), 'Acceso indebido')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByText('20 · Crítico')).toBeTruthy()
    expect(screen.getByText('4 · Bajo')).toBeTruthy()
    expect(saveRiskAssessment).toHaveBeenCalledWith(expect.objectContaining({ probability: 1, impact: 1 }), '')
  })

  it('requires a solution and resolution date before resolving an incident', async () => {
    const user = userEvent.setup()
    render(createElement(SecurityOperationsPanel, { kind: 'incidents', user: incidentUser, enabled: true }))
    await screen.findByText('No hay registros para mostrar.')
    await user.click(screen.getByRole('button', { name: /Registrar incidente/ }))
    await user.type(screen.getByLabelText('Descripción'), 'Interrupción del servicio')
    await user.type(screen.getByLabelText('Fecha de ocurrencia'), '2026-03-01T10:00')
    await user.selectOptions(screen.getAllByLabelText('Estado')[1], 'resuelto')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect((await screen.findByRole('alert')).textContent).toContain('fecha de resolución y solución aplicada')
    expect(listSecurityIncidents).toHaveBeenCalledWith({ page: 1, per_page: 100, status: 'abierto' })
    expect(saveSecurityIncident).not.toHaveBeenCalled()
  })

  it('submits a previous scan id and displays server verification results', async () => {
    const user = userEvent.setup()
    listVulnerabilityScans.mockResolvedValue([{ id: 'scan-old', application: 'Portal', scanned_at: '2026-02-28T15:00:00Z' }])
    createVulnerabilityScan.mockResolvedValue({
      id: 'scan-new',
      resolved_count: 1,
      verification_results: [{ vulnerability_id: 'CVE-1', status: 'sigue_presente' }],
    })
    render(createElement(SecurityOperationsPanel, { kind: 'scans', user: scanUser, enabled: true }))
    await screen.findByText('Portal')
    await user.click(screen.getByRole('button', { name: /Registrar escaneo/ }))
    await user.type(screen.getByLabelText('Aplicación'), 'Portal')
    await user.type(screen.getByLabelText('Escáner'), 'Scanner')
    await user.type(screen.getByLabelText('Fecha del escaneo'), '2026-03-01T10:00')
    await user.type(screen.getByLabelText('Referencia del reporte'), 'reports/scan-1')
    await user.selectOptions(screen.getByLabelText('Escaneo anterior para verificar correcciones'), 'scan-old')
    await user.type(screen.getByLabelText('Título'), 'Hallazgo')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    await waitFor(() => expect(createVulnerabilityScan).toHaveBeenCalledWith(expect.objectContaining({
      previous_scan_id: 'scan-old',
      report_reference: 'reports/scan-1',
      findings: [expect.objectContaining({ title: 'Hallazgo' })],
    })))
    expect(await screen.findByText('sigue_presente')).toBeTruthy()
    expect(screen.getByText(/Hallazgos resueltos: 1/)).toBeTruthy()
  })

  it('surfaces backend errors and keeps the records view available', async () => {
    listRiskAssessments.mockRejectedValue(new Error('No tienes permiso para consultar esta sección.'))
    render(createElement(SecurityOperationsPanel, { kind: 'risks', user: riskUser, enabled: true }))

    expect((await screen.findByRole('alert')).textContent).toContain('No tienes permiso')
    expect(screen.getByRole('button', { name: 'Actualizar' })).toBeTruthy()
  })

  it('shows a loading state while the list request is pending', async () => {
    let resolveList
    listRiskAssessments.mockReturnValue(new Promise((resolve) => { resolveList = resolve }))
    render(createElement(SecurityOperationsPanel, { kind: 'risks', user: riskUser, enabled: true }))
    expect(screen.getByRole('status').textContent).toContain('Cargando registros')
    resolveList([])
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('No hay registros'))
  })
})
