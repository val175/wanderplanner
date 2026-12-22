import { jwtVerify, createRemoteJWKSet } from 'jose'

const FIREBASE_PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'wanderplanner-dbee7'
const JWKS_URI = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

const JWKS = createRemoteJWKSet(new URL(JWKS_URI))

export async function verifyFirebaseToken(authHeader) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        console.error('[verifyFirebaseToken] Missing or invalid Authorization header')
        throw new Error('Unauthorized: Missing or invalid token')
    }

    const token = authHeader.split('Bearer ')[1]

    try {
        const { payload } = await jwtVerify(token, JWKS, {
            issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
            audience: FIREBASE_PROJECT_ID,
        })
        // Raw Firebase ID tokens carry the user id in `sub`; `uid` only exists in the Admin SDK
        return { ...payload, uid: payload.sub }
    } catch (error) {
        console.error('[verifyFirebaseToken] Token verification failed:', error.message)
        throw new Error('Unauthorized: Invalid token')
    }
}

const WINDOW_MS = 60_000
const requestLog = new Map() // `${endpoint}:${uid}` → timestamps in the last minute

// In memory, so it applies per server instance: it stops runaway loops and casual
// abuse of the free-tier Gemini quota, not a determined attacker.
export function isRateLimited(key, limit, now = Date.now()) {
    const recent = (requestLog.get(key) || []).filter(t => now - t < WINDOW_MS)
    if (recent.length >= limit) return true
    requestLog.set(key, [...recent, now])
    if (requestLog.size > 5000) {
        for (const [k, times] of requestLog) {
            if (now - times.at(-1) >= WINDOW_MS) requestLog.delete(k)
        }
    }
    return false
}

/**
 * Checks sign-in and the per-user rate limit. Works in Node and Edge handlers.
 * @returns {Promise<{status: number, error: string} | null>} null when allowed
 */
export async function denyRequest(req, endpoint, perMinute = 10) {
    const header = typeof req.headers.get === 'function'
        ? req.headers.get('authorization')
        : req.headers.authorization
    let user
    try {
        user = await verifyFirebaseToken(header)
    } catch {
        return { status: 401, error: 'Unauthorized' }
    }
    if (isRateLimited(`${endpoint}:${user.uid}`, perMinute)) {
        return { status: 429, error: 'Too many requests. Please wait a moment.' }
    }
    return null
}
