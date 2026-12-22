import { describe, it, expect, vi, afterEach } from 'vitest'
import { safeFetch, isInternalAddress } from './_safeFetch.js'

afterEach(() => vi.unstubAllGlobals())

describe('safeFetch', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1'])(
    'treats %s as internal', (ip) => expect(isInternalAddress(ip)).toBe(true))
  it.each(['8.8.8.8', '172.32.0.1', '2606:4700::1111', '::ffff:8.8.8.8'])(
    'treats %s as public', (ip) => expect(isInternalAddress(ip)).toBe(false))

  it.each(['http://127.0.0.1/', 'http://2130706433/', 'http://[::1]/', 'http://localhost:3000/', 'file:///etc/passwd'])(
    'refuses %s without making a request', async (url) => {
      const fetch = vi.fn()
      vi.stubGlobal('fetch', fetch)
      await expect(safeFetch(url)).rejects.toThrow()
      expect(fetch).not.toHaveBeenCalled()
    })

  it('refuses a public page that redirects to an internal address', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } }))
    vi.stubGlobal('fetch', fetch)
    await expect(safeFetch('http://8.8.8.8/')).rejects.toThrow('cannot be opened')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('follows relative redirects', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: '/next' } }))
      .mockResolvedValueOnce(new Response('ok'))
    vi.stubGlobal('fetch', fetch)
    expect(await (await safeFetch('http://8.8.8.8/start')).text()).toBe('ok')
    expect(String(fetch.mock.calls[1][0])).toBe('http://8.8.8.8/next')
  })
})
