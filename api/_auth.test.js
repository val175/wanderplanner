import { describe, it, expect, vi } from 'vitest'
import { denyRequest } from './_auth.js'

vi.mock('jose', () => ({
  createRemoteJWKSet: () => ({}),
  jwtVerify: async (token) => {
    if (token === 'bad') throw new Error('invalid')
    return { payload: { sub: token } } // real Firebase tokens have no `uid`
  },
}))

const node = (token) => ({ headers: { authorization: `Bearer ${token}` } })

describe('denyRequest', () => {
  it('rejects missing and invalid tokens', async () => {
    expect((await denyRequest({ headers: {} }, 'a')).status).toBe(401)
    expect((await denyRequest(node('bad'), 'a')).status).toBe(401)
  })
  it('limits each user separately, per endpoint', async () => {
    expect(await denyRequest(node('ann'), 'x', 1)).toBeNull()
    expect((await denyRequest(node('ann'), 'x', 1)).status).toBe(429)
    expect(await denyRequest(node('ben'), 'x', 1)).toBeNull()
    expect(await denyRequest(node('ann'), 'y', 1)).toBeNull()
  })
  it('reads Edge request headers', async () => {
    expect(await denyRequest({ headers: new Headers({ Authorization: 'Bearer edge' }) }, 'x')).toBeNull()
  })
})
