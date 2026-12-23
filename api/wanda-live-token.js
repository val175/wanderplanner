// api/wanda-live-token.js
// Gives signed-in users a single-use Gemini token for one Wanda Live session, so
// the real API key never reaches the browser. By default a token must be used
// within a minute and expires after 30.
// https://ai.google.dev/gemini-api/docs/ephemeral-tokens
import { denyRequest } from './_auth.js'
import { getCorsHeaders } from './_cors.js'

export const config = { runtime: 'edge' }

const TOKEN_URL = 'https://generativelanguage.googleapis.com/v1beta/auth_tokens'

export default async function handler(req) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: getCorsHeaders(req) })
  }
  if (req.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405, headers: getCorsHeaders(req) })
  }

  const denied = await denyRequest(req, 'wanda-live-token')
  if (denied) {
    return new Response(JSON.stringify({ error: denied.error }), {
      status: denied.status,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    })
  }

  const json = (status, body) => new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return json(500, { error: 'Not configured' })

  try {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({ uses: 1 }),
      signal: AbortSignal.timeout(10_000),
    })
    const { name } = res.ok ? await res.json() : {}
    if (name) return json(200, { token: name })
    console.error('[wanda-live-token] Token request failed:', res.status)
  } catch (err) {
    console.error('[wanda-live-token] Token request failed:', err.message)
  }

  // Never fall back to GEMINI_API_KEY: users can see whatever is returned here.
  // GEMINI_LIVE_API_KEY is an optional spare key that is restricted for this purpose.
  const spareKey = process.env.GEMINI_LIVE_API_KEY
  if (spareKey && spareKey !== apiKey) return json(200, { token: spareKey })
  return json(502, { error: 'Voice is unavailable right now' })
}
