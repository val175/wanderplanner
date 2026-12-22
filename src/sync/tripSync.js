/**
 * Saves local trip edits without overwriting other people's.
 *
 * Each save is a transaction that re-reads the trip and merges our edits into
 * whatever is there now. Between our commit and the listener reporting it, the
 * last known server version doesn't yet contain what we just saved. Merging
 * against it would resurrect an item added, saved and quickly deleted, so for
 * that window we remember what was sent and merge from that instead.
 *
 * Framework-free so it can be tested against a fake server. `io`:
 *   transact(id, fn)  fn(trip, version) → fields to write, or null for none.
 *                     May call fn more than once.
 *   create(id, trip)  write a brand-new trip
 *   queue(id, fields) write that survives offline (last write wins per field)
 *   isOnline()
 * `version` is the trip's server write time in ms (0 if unknown).
 */
import { changedFields, mergeTrip, withDocuments } from '../utils/tripMerge'

const SAVE_DELAY_MS = 1000
const APPLY_DELAY_MS = 300
const ACK_TIMEOUT_MS = 10_000

export function createTripSync({ io, getState, userId, applyRemote, onError = () => {} }) {
  const saving = new Set()      // ids with a transaction running
  const held = new Map()        // id → snapshot that arrived while saving
  const unconfirmed = new Map() // id → { sent, version, timer }
  let timer = null
  let stopped = false

  const localTrip = (state, id) =>
    state.trips[id] && withDocuments(state.trips[id], state.documentsByTrip?.[id])

  // Everyone on the traveler list must be able to open the trip
  const withMembers = (trip) => ({
    ...trip,
    memberIds: [...new Set([...(trip.memberIds || []), ...(trip.travelerIds || []), userId])],
  })

  const dirtyIds = () => {
    const state = getState()
    return Object.keys(state.trips).filter(id => {
      const base = state.syncBase?.[id]
      if (!base) return true
      const docs = state.documentsByTrip?.[id]
      if (state.trips[id] === base && (!docs || docs === base.documents)) return false
      return Object.keys(changedFields(base, localTrip(state, id))).length > 0
    })
  }

  function schedule(delay = SAVE_DELAY_MS) {
    if (stopped) return
    clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }

  function confirm(id) {
    clearTimeout(unconfirmed.get(id)?.timer)
    unconfirmed.delete(id)
  }

  function receive(snapshots, deletedIds = []) {
    const trips = {}
    const bases = {}
    for (const [id, { trip, version }] of Object.entries(snapshots)) {
      // Until the transaction settles we can't tell if this includes our save
      if (saving.has(id)) {
        held.set(id, { trip, version })
        continue
      }
      const save = unconfirmed.get(id)
      // Nothing can be written between a transaction's read and its commit, so
      // the first version after the one we read is ours.
      if (save && version > save.version) {
        bases[id] = save.sent
        confirm(id)
      }
      trips[id] = trip
    }
    deletedIds.forEach(id => { held.delete(id); confirm(id) })
    if (!Object.keys(trips).length && !deletedIds.length) return
    applyRemote({ trips, bases, deletedIds })
    // Give the app time to take in the new version before saving on top of it
    schedule(APPLY_DELAY_MS)
  }

  async function save(id) {
    const state = getState()
    const sent = localTrip(state, id)
    const base = state.syncBase?.[id]
    if (!sent || sent.deletedAt) return

    // These writes aren't awaited: offline they only resolve on reconnect
    if (!base) {
      Promise.resolve(io.create(id, changedFields({}, withMembers(sent)))).catch(onError)
      return
    }
    const queueOffline = () => {
      Promise.resolve(io.queue(id, changedFields(base, withMembers(sent)))).catch(onError)
    }
    if (!io.isOnline()) return queueOffline()

    let readVersion = null
    try {
      await io.transact(id, (serverTrip, version) => {
        readVersion = null
        if (!serverTrip || serverTrip.deletedAt) return null
        const fields = changedFields(serverTrip, withMembers(mergeTrip(base, sent, serverTrip)))
        if (Object.keys(fields).length === 0) return null
        readVersion = version
        return fields
      })
    } catch (err) {
      if (err?.code !== 'unavailable') throw err
      return queueOffline()
    }
    if (readVersion !== null) {
      unconfirmed.set(id, {
        sent,
        version: readVersion,
        timer: setTimeout(() => { unconfirmed.delete(id); schedule(0) }, ACK_TIMEOUT_MS),
      })
    }
  }

  async function flush() {
    clearTimeout(timer)
    await Promise.all(dirtyIds().map(async (id) => {
      // Later edits are picked up again when the current save is confirmed
      if (saving.has(id) || unconfirmed.has(id)) return
      saving.add(id)
      try {
        await save(id)
      } catch (err) {
        onError(err)
      } finally {
        saving.delete(id)
        const snapshot = held.get(id)
        held.delete(id)
        if (snapshot && !stopped) receive({ [id]: snapshot })
      }
    }))
  }

  return {
    receive,
    flush,
    /** Call after every local state change. */
    localChanged() {
      if (dirtyIds().length) schedule()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
      unconfirmed.forEach(({ timer: t }) => clearTimeout(t))
    },
  }
}
