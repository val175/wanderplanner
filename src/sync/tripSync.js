/**
 * Saves local trip edits without overwriting other people's.
 *
 * Each save is a transaction that re-reads the trip and merges our edits into
 * whatever is there now. A merge needs the version both sides started from.
 * Normally that is the last snapshot, but after a save it is what we sent:
 * merging against the older snapshot would resurrect an item that was added,
 * saved and quickly deleted. So once a save is committed we build on what was
 * sent, and ignore snapshots from before it, until one arrives that includes it.
 *
 * Before each save the edits also go into an outbox on the device, so they
 * survive being offline or the app being closed mid-save. The next visit
 * replays them on top of the server version. Every save adds an id to the
 * trip's `lastSaves`: if a save did reach the server but we never heard back,
 * that id tells us not to apply it a second time.
 *
 * Framework-free so it can be tested against a fake server. `io`:
 *   transact(id, fn)  fn(trip, version) → fields to write, or null for none.
 *                     May call fn more than once.
 *   create(id, trip)  write a brand-new trip
 *   outbox            unsaved edits kept on the device, see ./outbox
 *   queue(id, fields) offline write, used only when the outbox can't store the
 *                     edits (last write wins per field)
 *   isOnline()
 * `version` is the trip's server write time in ms (0 if unknown).
 *
 * Edits are kept as `{ base, steps: [{ saveId, trip, tried, saved }] }`: the
 * snapshot we started from, then our version of the trip at each save, the last
 * one holding all the edits. `tried` steps may be on the server without us
 * knowing, `saved` ones certainly are.
 */
import { generateId } from '../utils/helpers'
import { changedFields, copyForSync, deepEqual, mergeTrip, withDocuments } from '../utils/tripMerge'

const SAVE_DELAY_MS = 1000
const APPLY_DELAY_MS = 300
const RETRY_DELAY_MS = 15_000
const MAX_STEPS = 4
const MAX_SAVE_IDS = 50

const savedIds = (trip) => (Array.isArray(trip.lastSaves) ? trip.lastSaves : [])

/** The latest of our steps that `serverTrip` already contains. */
const lastStepIn = (edits, serverTrip) =>
  edits?.steps.findLast(s => s.saved || savedIds(serverTrip).includes(s.saveId))

/** Adds the edits the server doesn't have yet to its version of the trip. */
function replay(edits, serverTrip) {
  const common = lastStepIn(edits, serverTrip)
  const latest = edits.steps.at(-1)
  if (common === latest) return serverTrip
  return mergeTrip(common?.trip || edits.base, latest.trip, serverTrip)
}

export function createTripSync({ io, getState, userId, applyRemote, onError = () => {} }) {
  const saving = new Set()      // ids with a transaction running
  const held = new Map()        // id → snapshot that arrived while saving
  const unsaved = new Map()     // id → edits not in any snapshot yet
  const unconfirmed = new Map() // id → our last save is in any version after this one
  const earlier = new Map()     // id → list of edits left by earlier visits
  const seen = new Map()        // id → version of the last snapshot
  let timer = null
  let stopped = false

  const localTrip = (state, id) =>
    state.trips[id] && withDocuments(state.trips[id], state.documentsByTrip?.[id])

  // Everyone on the traveler list must be able to open the trip
  const withMembers = (trip) => ({
    ...trip,
    memberIds: [...new Set([...(trip.memberIds || []), ...(trip.travelerIds || []), userId])],
  })

  const withEarlierEdits = (id, serverTrip) =>
    (earlier.get(id) || []).reduce((trip, edits) => replay(edits, trip), serverTrip)

  const savedStep = (id) => unsaved.get(id)?.steps.findLast(s => s.saved)
  const mayBeOnServer = (id) => stepsAfter(id, savedStep(id)).some(s => s.tried)

  const dirtyIds = () => {
    const state = getState()
    return Object.keys(state.trips).filter(id => {
      const base = savedStep(id)?.trip || state.syncBase?.[id]
      // After a failed save, "back to how it was" still has to be sent
      if (!base || earlier.has(id) || mayBeOnServer(id)) return true
      return Object.keys(changedFields(base, localTrip(state, id))).length > 0
    })
  }

  function schedule(delay = SAVE_DELAY_MS) {
    if (stopped) return
    clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }

  /** Replaces the edits kept for a trip. @returns {boolean} whether the device stored them */
  function keep(id, base, steps) {
    if (!steps.length) {
      unsaved.delete(id)
      io.outbox.clear(id)
      return true
    }
    unsaved.set(id, { base, steps })
    // `saved` is left out: a later visit may start from an older cached snapshot
    return io.outbox.save(id, { base, steps: steps.map(({ saved, ...step }) => step) })
  }

  /** @returns {{ step: object, stored: boolean }} */
  function addStep(id, base, trip, tried) {
    const steps = (unsaved.get(id)?.steps || []).filter(s => s.tried)
    let step = steps.at(-1)
    // Repeating a save under the same id means it can't be applied twice
    if (!step || !deepEqual(step.trip, trip)) {
      step = { saveId: generateId(), trip, tried }
      steps.push(step)
    }
    return { step, stored: keep(id, base, steps.slice(-MAX_STEPS)) }
  }

  const stepsAfter = (id, step) => {
    const steps = unsaved.get(id)?.steps || []
    return steps.slice(steps.indexOf(step) + 1)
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
      if (!seen.has(id)) {
        const found = io.outbox.load(id)
        if (found.length) earlier.set(id, found)
      }
      seen.set(id, version)
      // A newer snapshot, with our last save in it, is on its way
      if (version <= unconfirmed.get(id)) continue
      unconfirmed.delete(id)
      // `common` can also be a save we thought had failed
      const common = lastStepIn(unsaved.get(id), trip)
      if (common) {
        bases[id] = common.trip
        if (!earlier.has(id)) io.outbox.clear(id)
        keep(id, common.trip, stepsAfter(id, common))
      }
      trips[id] = withEarlierEdits(id, trip)
    }
    deletedIds.forEach(id => {
      for (const map of [held, unsaved, unconfirmed, earlier, seen]) map.delete(id)
      io.outbox.clear(id)
    })
    if (!Object.keys(trips).length && !deletedIds.length) return
    applyRemote({ trips, bases, deletedIds })
    // Give the app time to take in the new version before saving on top of it
    schedule(APPLY_DELAY_MS)
  }

  async function save(id) {
    const state = getState()
    if (!state.trips[id] || state.trips[id].deletedAt) return
    const sent = copyForSync(localTrip(state, id)) // must not follow later edits
    const base = state.syncBase?.[id]

    // These writes aren't awaited: offline they only resolve on reconnect
    if (!base) {
      Promise.resolve(io.create(id, changedFields({}, withMembers(sent)))).catch(onError)
      return
    }
    const online = io.isOnline()
    const { step, stored } = addStep(id, base, sent, online)
    const edits = unsaved.get(id)
    const saveLater = () => {
      if (stored) return schedule(RETRY_DELAY_MS)
      Promise.resolve(io.queue(id, changedFields(base, withMembers(sent)))).catch(onError)
    }
    if (!online) return saveLater()

    let result
    try {
      await io.transact(id, (serverTrip, version) => {
        result = { missing: !serverTrip }
        if (!serverTrip || serverTrip.deletedAt) return null
        result.after = version - 1 // nothing to write: this very version has our edits
        const merged = replay(edits, withEarlierEdits(id, serverTrip))
        const fields = changedFields(serverTrip, withMembers(merged))
        if (Object.keys(fields).length === 0) return null
        result.after = version
        const replayed = (earlier.get(id) || []).flatMap(e => e.steps.map(s => s.saveId))
        return { ...fields, lastSaves: [...savedIds(serverTrip), ...replayed, step.saveId].slice(-MAX_SAVE_IDS) }
      })
    } catch (err) {
      if (err?.code === 'unavailable') return saveLater()
      // Refused for good: don't bring the edit back on every visit
      if (['permission-denied', 'invalid-argument'].includes(err?.code)) io.outbox.clear(id)
      throw err
    }
    if (result.missing) return saveLater() // created offline and not uploaded yet
    earlier.delete(id)
    step.saved = true
    // The outbox keeps everything until a snapshot has it: if the app is reopened
    // offline, it starts from the last snapshot
    if (result.after >= seen.get(id)) unconfirmed.set(id, result.after)
    else keep(id, base, stepsAfter(id, step))
  }

  async function flush() {
    clearTimeout(timer)
    // Edits made during a save are sent after it. Until then keep them on the
    // device, in case the app is closed.
    const busy = [...saving]
    for (const id of busy) {
      const trip = localTrip(getState(), id)
      if (trip && unsaved.has(id)) addStep(id, unsaved.get(id).base, copyForSync(trip), false)
    }
    const dirty = dirtyIds()
    for (const [id, { base, steps }] of unsaved) {
      // Edits undone before they were ever sent must not come back
      if (!busy.includes(id) && !dirty.includes(id)) keep(id, base, steps.filter(s => s.tried))
    }
    await Promise.all(dirty.filter(id => !busy.includes(id)).map(async (id) => {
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
      if (saving.size || unsaved.size || dirtyIds().length) schedule()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
