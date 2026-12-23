/**
 * Unsaved trip edits, kept on the device until the server has them.
 *
 * Holds the edited trip together with the version it was based on (see
 * tripSync), so edits made offline can be merged later instead of overwriting
 * the whole field.
 * Every page load writes under its own key, so two open tabs don't replace
 * each other's edits.
 */
import { generateId } from '../utils/helpers'

const PREFIX = 'wanderplan_outbox'
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

export function createOutbox(userId, storage = window.localStorage) {
  const pageId = generateId()
  const ownKey = (tripId) => `${PREFIX}:${userId}:${tripId}:${pageId}`
  const loaded = new Map() // tripId → keys this page has taken over
  const keysFor = (tripId) => {
    const prefix = `${PREFIX}:${userId}:${tripId}:`
    return Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(k => k.startsWith(prefix))
  }

  return {
    /** @returns {boolean} false when it couldn't be stored (storage full or blocked) */
    save(tripId, edits) {
      try {
        storage.setItem(ownKey(tripId), JSON.stringify({ ...edits, at: Date.now() }))
        return true
      } catch {
        return false
      }
    },

    /** Edits from earlier visits (and other tabs), oldest first. */
    load(tripId) {
      try {
        const keys = keysFor(tripId)
        loaded.set(tripId, keys)
        return keys
          .map(key => JSON.parse(storage.getItem(key)))
          .filter(edits => edits?.steps?.length && Date.now() - edits.at < MAX_AGE_MS)
          .sort((a, b) => a.at - b.at)
      } catch {
        return []
      }
    },

    /** Drops this page's edits and the ones it loaded, not those of other open tabs. */
    clear(tripId) {
      try {
        const keys = [ownKey(tripId), ...(loaded.get(tripId) || [])]
        keys.forEach(key => storage.removeItem(key))
        loaded.delete(tripId)
      } catch { /* storage blocked: nothing was saved either */ }
    },
  }
}
