// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getSecurityAuditEvents, recordSecurityAuditEvent } from './securityAuditLog'

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true })))
})

describe('security audit log', () => {
  it('records application events with a timestamp and id', () => {
    const event = recordSecurityAuditEvent({
      category: 'application',
      action: 'reservation_created',
      result: 'success',
      actor: 'u-1',
      target: 'reservation-1',
    })

    expect(event.id).toBeTruthy()
    expect(event.timestamp).toBeTruthy()
    expect(getSecurityAuditEvents()).toContainEqual(event)
  })

  it('records security events and attempts backend persistence', () => {
    localStorage.setItem('token', 'test-token')
    recordSecurityAuditEvent({
      category: 'security',
      action: 'login',
      result: 'failed',
      target: 'student@ucb.edu.bo',
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/security/auth-events'),
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
      }),
    )
  })

  it('keeps no more than 200 local events', () => {
    for (let index = 0; index < 205; index += 1) {
      recordSecurityAuditEvent({ category: 'application', action: 'operation', result: 'success' })
    }

    expect(getSecurityAuditEvents()).toHaveLength(200)
  })
})
