// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildInstitutionalUserPayload, canCreateInstitutionalUser } from './institutionalUser'
import { createInstitutionalUser } from '../services/profileService'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

const validForm = {
  name: 'Ana Pérez',
  profile_type: 'student',
  first_name: 'Ana',
  paternal_surname: 'Pérez',
  maternal_surname: 'López',
  username: '',
  phone: '',
  faculty: '',
  career: '',
  campus: '',
}

describe('institutional account creation', () => {
  it('requires both the access-administrator role and create permission', () => {
    expect(canCreateInstitutionalUser({ role: 'Administrador de Accesos', permissions: ['crear_usuarios'] })).toBe(true)
    expect(canCreateInstitutionalUser({ role: 'Administrador', permissions: ['crear_usuarios'] })).toBe(false)
    expect(canCreateInstitutionalUser({ role: 'Administrador de Accesos', permissions: [] })).toBe(false)
  })

  it('omits optional fields and normalizes a provided institutional email', () => {
    expect(buildInstitutionalUserPayload({ ...validForm, username: ' ANA@UCB.EDU.BO ', campus: 'La Paz' })).toEqual({
      name: 'Ana Pérez',
      profile_type: 'student',
      first_name: 'Ana',
      paternal_surname: 'Pérez',
      maternal_surname: 'López',
      username: 'ana@ucb.edu.bo',
      campus: 'La Paz',
    })
    expect(buildInstitutionalUserPayload(validForm)).not.toHaveProperty('username')
  })

  it('rejects invalid emails and incomplete identity fields', () => {
    expect(() => buildInstitutionalUserPayload({ ...validForm, username: 'not-an-email' })).toThrow('correo institucional válido')
    expect(() => buildInstitutionalUserPayload({ ...validForm, first_name: ' ' })).toThrow('nombre y los apellidos')
  })

  it('posts to the v1 users endpoint and returns a one-time credential response', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'user-1', temporary_password: 'one-time-secret' }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(createInstitutionalUser(buildInstitutionalUserPayload(validForm))).resolves.toEqual({
      id: 'user-1',
      temporary_password: 'one-time-secret',
    })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/users\/$/)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).not.toHaveProperty('temporary_password')
  })

  it('maps a duplicate-account response to a useful conflict message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({}),
    }))

    await expect(createInstitutionalUser(buildInstitutionalUserPayload(validForm))).rejects.toThrow('Ya existe una cuenta')
  })
})
