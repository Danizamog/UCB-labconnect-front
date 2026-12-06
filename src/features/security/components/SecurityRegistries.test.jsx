// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SecurityRegistries from './SecurityRegistries'
import {
  deleteIncidentRegisterEntry,
  deleteRiskMatrixEntry,
  listIncidentRegister,
  listRiskMatrix,
  saveIncidentRegisterEntry,
  saveRiskMatrixEntry,
} from '../services/securityService'

vi.mock('../services/securityService', () => ({
  deleteIncidentRegisterEntry: vi.fn(),
  deleteRiskMatrixEntry: vi.fn(),
  listIncidentRegister: vi.fn(),
  listRiskMatrix: vi.fn(),
  saveIncidentRegisterEntry: vi.fn(),
  saveRiskMatrixEntry: vi.fn(),
}))

const editor = { permissions: ['consultar_matriz_riesgos', 'gestionar_matriz_riesgos', 'consultar_incidentes_seguridad', 'registrar_incidentes_seguridad'] }
const viewer = { permissions: ['consultar_matriz_riesgos', 'consultar_incidentes_seguridad'] }

const riskRecord = {
  id: 'r1', asset: 'API Gateway', threat: 'Cabeceras faltantes', consequence: 'MIME-sniffing', probability: 3, impact: 2,
  inherent_score: 6, inherent_level: 'Moderado', treatment: 'Reducir', controls: 'Middleware nosniff', control_type: 'P',
  control_level: 'A', control_frequency: 'PT', residual_probability: 1, residual_impact: 1, residual_score: 1,
  residual_level: 'Bajo', created_by: 'osi@ucb.edu.bo', updated_by: 'osi@ucb.edu.bo',
}
const incidentRecord = {
  id: 'i1', description: 'Errores 500 en roles', occurred_at: '2026-12-02', resolved_at: '', affected_assets: 'role-service',
  typology: '8. Mal funcionamiento del software', threat: 'Dependencia caída', impact: 'Alto', urgency: 'Alta',
  criticality: 'Crítico', solution_applied: '', created_by: 'osi@ucb.edu.bo', updated_by: 'osi@ucb.edu.bo',
}

beforeEach(() => {
  vi.resetAllMocks()
  listRiskMatrix.mockResolvedValue([riskRecord])
  listIncidentRegister.mockResolvedValue([incidentRecord])
})

afterEach(cleanup)

describe('SecurityRegistries', () => {
  it('carga la matriz desde la API y no usa almacenamiento local', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    render(<SecurityRegistries user={editor} />)

    expect(await screen.findByText('API Gateway')).toBeTruthy()
    expect(screen.getByText('Moderado')).toBeTruthy()
    expect(listRiskMatrix).toHaveBeenCalledTimes(1)
    expect(setItem).not.toHaveBeenCalled()
  })

  it('muestra el registro de incidentes con la criticidad calculada por el servidor', async () => {
    const user = userEvent.setup()
    render(<SecurityRegistries user={editor} />)

    await user.click(await screen.findByRole('tab', { name: 'Registro de incidentes' }))

    expect(await screen.findByText('Errores 500 en roles')).toBeTruthy()
    expect(screen.getAllByText('Crítico').length).toBeGreaterThan(0)
    expect(screen.getByText('Pendiente')).toBeTruthy()
  })

  it('un usuario de solo consulta no ve el formulario ni las acciones de edición', async () => {
    render(<SecurityRegistries user={viewer} />)

    expect(await screen.findByText('API Gateway')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Agregar riesgo/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Editar riesgo/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Eliminar riesgo/ })).toBeNull()
    expect(screen.getByText(/solo consulta/i)).toBeTruthy()
  })

  it('sin permisos de consulta explica que no hay acceso y no llama a la API', () => {
    render(<SecurityRegistries user={{ permissions: [] }} />)

    expect(screen.getByText(/No tienes permiso/)).toBeTruthy()
    expect(listRiskMatrix).not.toHaveBeenCalled()
    expect(listIncidentRegister).not.toHaveBeenCalled()
  })

  it('solo muestra las vistas que el usuario puede consultar', async () => {
    render(<SecurityRegistries user={{ permissions: ['consultar_incidentes_seguridad'] }} />)

    expect(await screen.findByText('Errores 500 en roles')).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Matriz de riesgos' })).toBeNull()
    expect(listRiskMatrix).not.toHaveBeenCalled()
  })

  it('crea un riesgo por la API y lo agrega a la lista con los valores del servidor', async () => {
    const created = { ...riskRecord, id: 'r2', asset: 'Base de datos', inherent_score: 16, inherent_level: 'Alto' }
    saveRiskMatrixEntry.mockResolvedValue(created)
    const user = userEvent.setup()
    render(<SecurityRegistries user={editor} />)
    await screen.findByText('API Gateway')

    await user.click(screen.getByRole('button', { name: 'Nuevo riesgo' }))
    await user.type(screen.getByLabelText('Activo de información'), 'Base de datos')
    await user.type(screen.getByLabelText('Amenaza / vulnerabilidad'), 'Acceso no autorizado')
    await user.type(screen.getByLabelText('Consecuencia / riesgo'), 'Fuga de información')
    await user.selectOptions(screen.getByLabelText('Probabilidad (P)'), '4')
    await user.selectOptions(screen.getByLabelText('Impacto (I)'), '4')
    await user.click(screen.getByRole('button', { name: /Agregar riesgo/ }))

    await waitFor(() => expect(saveRiskMatrixEntry).toHaveBeenCalledTimes(1))
    const [payload, id] = saveRiskMatrixEntry.mock.calls[0]
    expect(id).toBeNull()
    expect(payload).toMatchObject({ asset: 'Base de datos', probability: 4, impact: 4, residual_probability: 1 })
    expect(payload).not.toHaveProperty('inherent_score')
    expect(await screen.findByText('Base de datos')).toBeTruthy()
    expect(screen.getByText('Alto')).toBeTruthy()
  })

  it('edita un riesgo existente enviando su identificador', async () => {
    saveRiskMatrixEntry.mockResolvedValue({ ...riskRecord, threat: 'Cabeceras corregidas' })
    const user = userEvent.setup()
    render(<SecurityRegistries user={editor} />)
    await screen.findByText('API Gateway')

    await user.click(screen.getByRole('button', { name: 'Editar riesgo 1' }))
    const threat = screen.getByLabelText('Amenaza / vulnerabilidad')
    await user.clear(threat)
    await user.type(threat, 'Cabeceras corregidas')
    await user.click(screen.getByRole('button', { name: /Guardar cambios/ }))

    await waitFor(() => expect(saveRiskMatrixEntry).toHaveBeenCalledTimes(1))
    expect(saveRiskMatrixEntry.mock.calls[0][1]).toBe('r1')
    expect(await screen.findByText('Cabeceras corregidas')).toBeTruthy()
  })

  it('muestra el error del servidor al guardar y conserva lo escrito', async () => {
    saveRiskMatrixEntry.mockRejectedValue(new Error('Revisa los campos del formulario; el servidor rechazó los datos.'))
    const user = userEvent.setup()
    render(<SecurityRegistries user={editor} />)
    await screen.findByText('API Gateway')

    await user.click(screen.getByRole('button', { name: 'Nuevo riesgo' }))
    await user.type(screen.getByLabelText('Activo de información'), 'Servidor')
    await user.type(screen.getByLabelText('Amenaza / vulnerabilidad'), 'Amenaza')
    await user.type(screen.getByLabelText('Consecuencia / riesgo'), 'Consecuencia')
    await user.click(screen.getByRole('button', { name: /Agregar riesgo/ }))

    expect((await screen.findAllByRole('alert'))[0].textContent).toMatch(/el servidor rechazó/)
    expect(screen.getByLabelText('Activo de información').value).toBe('Servidor')
  })

  it('elimina un riesgo por la API solo si se confirma', async () => {
    deleteRiskMatrixEntry.mockResolvedValue(null)
    const confirm = vi.spyOn(window, 'confirm')
    const user = userEvent.setup()
    render(<SecurityRegistries user={editor} />)
    await screen.findByText('API Gateway')

    confirm.mockReturnValueOnce(false)
    await user.click(screen.getByRole('button', { name: 'Eliminar riesgo 1' }))
    expect(deleteRiskMatrixEntry).not.toHaveBeenCalled()

    confirm.mockReturnValueOnce(true)
    await user.click(screen.getByRole('button', { name: 'Eliminar riesgo 1' }))
    await waitFor(() => expect(deleteRiskMatrixEntry).toHaveBeenCalledWith('r1'))
    await waitFor(() => expect(screen.queryByText('API Gateway')).toBeNull())
  })

  it('avisa cuando la base de datos no responde y permite reintentar', async () => {
    listRiskMatrix.mockRejectedValueOnce(new Error('El servicio de seguridad no está disponible temporalmente.'))
    const user = userEvent.setup()
    render(<SecurityRegistries user={editor} />)

    expect((await screen.findByRole('alert')).textContent).toMatch(/no está disponible/)

    await user.click(screen.getByRole('button', { name: /Reintentar/ }))
    expect(await screen.findByText('API Gateway')).toBeTruthy()
    expect(listRiskMatrix).toHaveBeenCalledTimes(2)
  })

  it('registra un incidente y la lista recibe la criticidad del servidor', async () => {
    saveIncidentRegisterEntry.mockResolvedValue({ ...incidentRecord, id: 'i2', description: 'Nuevo incidente', criticality: 'Moderado' })
    const user = userEvent.setup()
    render(<SecurityRegistries user={editor} />)
    await user.click(await screen.findByRole('tab', { name: 'Registro de incidentes' }))
    await screen.findByText('Errores 500 en roles')

    await user.click(screen.getByRole('button', { name: 'Nuevo incidente' }))
    await user.type(screen.getByLabelText('Descripción del incidente'), 'Nuevo incidente')
    await user.type(screen.getByLabelText('Fecha de ocurrencia'), '2026-12-04')
    await user.type(screen.getByLabelText('Activos afectados'), 'gateway')
    await user.type(screen.getByLabelText('Amenaza'), 'Prueba')
    await user.click(screen.getByRole('button', { name: /Agregar incidente/ }))

    await waitFor(() => expect(saveIncidentRegisterEntry).toHaveBeenCalledTimes(1))
    expect(saveIncidentRegisterEntry.mock.calls[0][0]).toMatchObject({ description: 'Nuevo incidente', occurred_at: '2026-12-04' })
    expect(await within(screen.getByRole('region', { name: 'Registro de incidentes' })).findByText('Nuevo incidente')).toBeTruthy()
    expect(deleteIncidentRegisterEntry).not.toHaveBeenCalled()
  })
})
