/**
 * Three-way merge for trips edited by several people at once.
 *
 * Given the version both sides started from (`base`), the version with our
 * unsaved edits (`local`) and the current server version (`remote`), returns a
 * trip containing both sets of changes. Rules:
 *   - Only one side changed a value → that change is kept.
 *   - Both changed it → objects and lists of `{ id }` items merge recursively,
 *     lists of plain values (votes, member ids) merge as sets, anything else
 *     takes the local value.
 *   - An item deleted on either side stays deleted.
 */
import { recomputeBudgetActuals } from './budgetActuals'

const isPlainObject = (v) =>
  v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype

const isPrimitiveList = (list) => list.every(v => v === null || typeof v !== 'object')

const hasUniqueIds = (list) =>
  list.every(v => isPlainObject(v) && v.id != null) && new Set(list.map(v => v.id)).size === list.length

/** Structural equality. A key set to `undefined` equals a missing key (Firestore can't store it). */
export function deepEqual(a, b) {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]))
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => deepEqual(a[k], b[k]))
  }
  if (typeof a?.isEqual === 'function') return a.isEqual(b) // Firestore Timestamp etc.
  return false
}

function mergePrimitiveLists(base, local, remote) {
  const removed = base.filter(v => !local.includes(v))
  const added = local.filter(v => !base.includes(v) && !remote.includes(v))
  return [...remote.filter(v => !removed.includes(v)), ...added]
}

function mergeItemLists(base, local, remote) {
  const byId = (list) => new Map(list.map(item => [item.id, item]))
  const [baseMap, localMap, remoteMap] = [byId(base), byId(local), byId(remote)]

  const merged = new Map()
  for (const id of new Set([...localMap.keys(), ...remoteMap.keys()])) {
    const l = localMap.get(id)
    const r = remoteMap.get(id)
    if (l && r) merged.set(id, mergeValue(baseMap.get(id), l, r))
    else if (!baseMap.has(id)) merged.set(id, l || r) // added by one side
    // otherwise one side deleted it → leave it out
  }

  // Follow the local order only if we reordered; otherwise the server's.
  const shared = base.map(i => i.id).filter(id => localMap.has(id))
  const localShared = local.map(i => i.id).filter(id => baseMap.has(id))
  const reordered = !deepEqual(shared, localShared)
  const [lead, follow] = (reordered ? [local, remote] : [remote, local]).map(l => l.map(i => i.id))

  const order = lead.filter(id => merged.has(id))
  follow.forEach((id, i) => {
    if (!merged.has(id) || order.includes(id)) return
    // Slot new items in after the neighbour they were added next to
    const prev = follow.slice(0, i).reverse().find(p => order.includes(p))
    order.splice(prev === undefined ? 0 : order.indexOf(prev) + 1, 0, id)
  })
  return order.map(id => merged.get(id))
}

function mergeObjects(base, local, remote) {
  const out = {}
  for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
    const value = mergeValue(base[key], local[key], remote[key])
    if (value !== undefined) out[key] = value
  }
  return out
}

export function mergeValue(base, local, remote) {
  if (deepEqual(local, remote) || deepEqual(local, base)) return remote
  if (deepEqual(remote, base)) return local
  if (Array.isArray(local) && Array.isArray(remote)) {
    const baseList = Array.isArray(base) ? base : []
    const all = [baseList, local, remote]
    if (all.every(isPrimitiveList)) return mergePrimitiveLists(baseList, local, remote)
    if (all.every(hasUniqueIds)) return mergeItemLists(baseList, local, remote)
    return local
  }
  if (isPlainObject(local) && isPlainObject(remote)) {
    return mergeObjects(isPlainObject(base) ? base : {}, local, remote)
  }
  return local
}

/** Restores values derived from other fields, which can't be merged on their own. */
export function normalizeTrip(trip) {
  const next = recomputeBudgetActuals(trip)
  const numbers = (next.itinerary || []).map(d => d.dayNumber)
  if (new Set(numbers).size === numbers.length) return next
  // Two people each added "day 4"
  return { ...next, itinerary: next.itinerary.map((d, i) => ({ ...d, dayNumber: i + 1 })) }
}

export function mergeTrip(base, local, remote) {
  const merged = mergeObjects(base, local, remote)
  // A top-level field missing locally is never treated as a deletion
  for (const key of Object.keys(remote)) {
    if (local[key] === undefined) merged[key] = remote[key]
  }
  return normalizeTrip(merged)
}

/** The trip as stored on the server, where documents live inside the trip. */
export function withDocuments(trip, documents) {
  return { ...trip, documents: documents || trip.documents || {} }
}

/** Deep copy without `undefined` values, which Firestore rejects. */
export function copyForSync(value) {
  if (Array.isArray(value)) return value.map(v => (v === undefined ? null : copyForSync(v)))
  if (!isPlainObject(value)) return value
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, copyForSync(v)])
  )
}

/** Top-level fields of `next` that differ from `prev`, ready to write. */
export function changedFields(prev, next) {
  return Object.fromEntries(
    Object.keys(next)
      .filter(key => next[key] !== undefined && !deepEqual(prev[key], next[key]))
      .map(key => [key, copyForSync(next[key])])
  )
}
