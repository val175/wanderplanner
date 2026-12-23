import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const denyRequest = vi.hoisted(() => vi.fn())
vi.mock('./_auth.js', () => ({ denyRequest }))
const { default: handler } = await import('./wanda-live-token.js')

const call = async () => {
  const res = await handler(new Request('https://api.test/api/wanda-live-token'))
  return { status: res.status, body: await res.text() }
}

describe('wanda-live-token', () => {
  beforeEach(() => {
    denyRequest.mockResolvedValue(null)
    vi.stubEnv('GEMINI_API_KEY', 'main-key')
    vi.stubEnv('GEMINI_LIVE_API_KEY', '')
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('returns a single-use token', async () => {
    const fetch = vi.fn(async () => Response.json({ name: 'auth_tokens/abc' }))
    vi.stubGlobal('fetch', fetch)
    expect(await call()).toEqual({ status: 200, body: '{"token":"auth_tokens/abc"}' })
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ uses: 1 })
  })

  it.each([
    ['refuses', async () => new Response('no', { status: 403 })],
    ['is unreachable', async () => { throw new Error('timeout') }],
    ['answers without a token', async () => Response.json({})],
  ])('never hands out the main key when Google %s', async (_, fetch) => {
    vi.stubGlobal('fetch', fetch)
    const res = await call()
    expect(res.status).toBe(502)
    expect(res.body).not.toContain('main-key')
    vi.stubEnv('GEMINI_LIVE_API_KEY', 'main-key') // same key by mistake
    expect((await call()).body).not.toContain('main-key')
    vi.stubEnv('GEMINI_LIVE_API_KEY', 'spare-key')
    expect((await call()).body).toBe('{"token":"spare-key"}')
  })

  it('requires sign-in', async () => {
    denyRequest.mockResolvedValue({ status: 401, error: 'Unauthorized' })
    expect((await call()).status).toBe(401)
  })
})
