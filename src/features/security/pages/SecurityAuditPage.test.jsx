// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SecurityAuditPage from './SecurityAuditPage'

const permissions = ['consultar_auditoria_seguridad', 'consultar_incidentes_seguridad', 'consultar_matriz_riesgos']
const created = '2026-12-04T15:00:00Z'
const page = (items) => ({ items, page: 1, totalItems: items.length, totalPages: items.length ? 1 : 0, snapshotAt: created })
const fetchMock = vi.fn((url) => {
  const path = new URL(url).pathname
  const data = {
    '/api/v1/security/summary': { counts: { incidents: 1 }, asOf: created },
    '/api/v1/security/incidents': page([{ id: 'i1', title: 'Hallazgo de seguridad', status: 'abierto', created }]),
    '/api/v1/security/risk-matrix': [{ id: 'r1', asset: 'API Gateway', inherent_score: 6, inherent_level: 'Moderado' }],
    '/api/v1/security/incident-register': [{ id: 'i2', description: 'Incidente gestionado', criticality: 'Leve' }],
    '/api/v1/security/application-events': page([{ id: 'e1', action: 'reservation.created', result: 'success', target_id: 'res-1', created }]),
    '/api/v1/roles/history': page([]),
  }[path]
  return Promise.resolve(data ? Response.json(data) : Response.json({ detail: 'Not Found' }, { status: 404 }))
})

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  window.history.replaceState({}, '', '/app/seguridad')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function requestsFor(route) {
  return fetchMock.mock.calls.map(([url]) => new URL(url)).filter(({ pathname }) => pathname.endsWith('/' + route))
}

it('usa los estados reconocidos por la API de incidentes y permite limpiar el filtro', async () => {
  const user = userEvent.setup()
  render(<SecurityAuditPage user={{ permissions }} />)

  await user.click(await screen.findByRole('link', { name: /Incidentes pendientes/ }))
  expect(await screen.findByText('Hallazgo de seguridad')).toBeTruthy()
  expect(requestsFor('incidents')[0].searchParams.get('status')).toBe('unresolved')

  await user.selectOptions(screen.getByLabelText('Estado'), 'open')
  await waitFor(() => expect(requestsFor('incidents').at(-1).searchParams.get('status')).toBe('open'))
  await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
  await waitFor(() => expect(requestsFor('incidents').at(-1).searchParams.get('status')).toBeNull())
})

it('carga la matriz, el registro manual y los logs desde sus rutas correspondientes', async () => {
  const user = userEvent.setup()
  render(<SecurityAuditPage user={{ permissions }} currentHash="#risks" />)
  expect(await screen.findByText('API Gateway')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'Actualizar' }))
  await waitFor(() => expect(requestsFor('risk-matrix')).toHaveLength(2))
  expect(requestsFor('risks')).toHaveLength(0)

  const manual = render(<SecurityAuditPage user={{ permissions }} currentHash="#incident-register" />)
  expect(await within(manual.container).findByText('Incidente gestionado')).toBeTruthy()

  const app = render(<SecurityAuditPage user={{ permissions }} currentHash="#applicationEvents" />)
  expect(await within(app.container).findByText('Reserva de laboratorio creada')).toBeTruthy()
  expect(requestsFor('application-events')[0].searchParams.get('paginated')).toBe('true')
})

it('evita consultar una fuente sin el permiso correspondiente', async () => {
  render(<SecurityAuditPage user={{ permissions: ['consultar_incidentes_seguridad'] }} currentHash="#applicationEvents" />)
  await screen.findByRole('heading', { name: 'Resumen' })
  expect(screen.queryByRole('link', { name: 'Logs de aplicación' })).toBeNull()
  expect(requestsFor('application-events')).toHaveLength(0)
})
