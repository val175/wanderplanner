// Fetches user-supplied URLs without letting them reach internal services (SSRF).
import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'

const MAX_REDIRECTS = 8
const TIMEOUT_MS = 15_000

const internal = new BlockList()
for (const [net, prefix] of [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
    ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
    ['224.0.0.0', 4], ['240.0.0.0', 4],
]) internal.addSubnet(net, prefix, 'ipv4')
for (const [net, prefix] of [
    ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
]) internal.addSubnet(net, prefix, 'ipv6')

export function isInternalAddress(ip) {
    // BlockList also matches IPv4-mapped IPv6 (::ffff:127.0.0.1) against the IPv4 rules
    return internal.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4')
}

async function assertPublicUrl(url) {
    if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Only http:// and https:// URLs are supported.')
    }
    const host = url.hostname.replace(/^\[|\]$/g, '')
    const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map(a => a.address)
    if (!addresses.length || addresses.some(isInternalAddress)) {
        throw new Error('This URL cannot be opened.')
    }
}

/** Like fetch() for GET requests, but checks every redirect hop. */
export async function safeFetch(rawUrl, { headers } = {}) {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    let url = new URL(rawUrl)
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        await assertPublicUrl(url)
        const response = await fetch(url, { headers, redirect: 'manual', signal })
        const location = response.status >= 300 && response.status < 400 && response.headers.get('location')
        if (!location) return response
        await response.body?.cancel()
        url = new URL(location, url)
    }
    throw new Error('Too many redirects')
}
