import { generateId, cloneDeep } from '../../utils/helpers'
import { updateTrip } from '../reducerUtils'
import { getEffectiveStatus } from '../../utils/tripStatus'
import { copyForSync, deepEqual, mergeTrip, normalizeTrip, withDocuments } from '../../utils/tripMerge'

export const tripCrudCases = {
  SET_ACTIVE_TRIP: (state, payload) =>
    ({ ...state, activeTripId: payload, activeTab: 'overview' }),

  ADD_TRIP: (state, payload) => {
    const trips = { ...state.trips, [payload.id]: payload }
    return { ...state, trips, activeTripId: payload.id, activeTab: 'overview' }
  },

  UPDATE_TRIP: (state, payload) =>
    updateTrip(state, payload.id, payload.updates),

  DELETE_TRIP: (state, payload) => {
    const trips = { ...state.trips }
    delete trips[payload]
    const documentsByTrip = { ...(state.documentsByTrip || {}) }
    delete documentsByTrip[payload]
    const remaining = Object.keys(trips)
    return {
      ...state,
      trips,
      documentsByTrip,
      activeTripId: remaining.length > 0 ? remaining[0] : null,
      activeTab: 'overview',
    }
  },

  // The copy is private to whoever made it: nobody else asked to join a new trip
  DUPLICATE_TRIP: (state, { id, userId }) => {
    const original = state.trips[id]
    if (!original || !userId) return state
    const newId = generateId()
    const clone = cloneDeep(withDocuments(original, state.documentsByTrip?.[id]))
    clone.id = newId
    clone.name = original.name + ' (Copy)'
    clone.createdAt = new Date().toISOString()
    // Each trip needs its own invite link — a shared shareId would point at the original.
    clone.shareId = null
    delete clone.joinedWithShareId
    delete clone.lastSaves
    clone.memberIds = [userId]
    clone.travelerIds = [userId]
    clone.travelers = 1
    clone.travelersSnapshot = (original.travelersSnapshot || []).filter(s => s.id === userId)
    // The files still belong to the original, so deleting a document from the
    // copy must not delete the file (storagePath) or the original's entry (tripId).
    clone.documents = Object.fromEntries(
      Object.entries(clone.documents).map(([docId, d]) => [docId, { ...d, tripId: newId, storagePath: '' }])
    )
    return {
      ...state,
      trips: { ...state.trips, [newId]: clone },
      documentsByTrip: { ...(state.documentsByTrip || {}), [newId]: clone.documents },
      activeTripId: newId,
    }
  },

  RENAME_TRIP: (state, payload) =>
    updateTrip(state, payload.id, { name: payload.name }),

  REFRESH_TRAVELER_SNAPSHOT: (state, payload) =>
    updateTrip(state, state.activeTripId, trip => {
      const { travelerId, name, photo } = payload
      const snapshot = trip.travelersSnapshot || []
      const exists = snapshot.some(s => s.id === travelerId)
      const newEntry = { id: travelerId, name, photo }
      const nextSnapshot = exists
        ? snapshot.map(s => s.id === travelerId ? { ...s, ...newEntry } : s)
        : [...snapshot, newEntry]
      return { ...trip, travelersSnapshot: nextSnapshot }
    }),

  UPDATE_NOTES: (state, payload) =>
    updateTrip(state, state.activeTripId, { notes: payload }),

  // LOG_ACTIVITY — defined in ACTIONS but not yet implemented; returns state unchanged
  LOG_ACTIVITY: (state, _payload) => state,

  GENERATE_SHARE_LINK: (state, payload) =>
    updateTrip(state, payload.tripId, { shareId: payload.shareId }),

  REVOKE_SHARE_LINK: (state, payload) =>
    updateTrip(state, payload, { shareId: null }),

  ARCHIVE_TRIP: (state, payload) =>
    updateTrip(state, payload, { archivedAt: new Date().toISOString() }),

  UNARCHIVE_TRIP: (state, payload) =>
    updateTrip(state, payload, { archivedAt: null }),

  DUPLICATE_AS_TEMPLATE: (state, payload) => {
    const { tripId, profileId, uid } = payload
    const original = state.trips[tripId]
    if (!original) return state
    const newId = generateId()
    const clone = cloneDeep(original)
    clone.id = newId
    clone.name = original.name + ' (Template)'
    clone.createdAt = new Date().toISOString()
    clone.startDate = ''
    clone.endDate = ''
    clone.shareId = null
    clone.archivedAt = null
    clone.spendingLog = []
    clone.bookings = (clone.bookings || []).map(b => ({
      ...b,
      confirmationNumber: '',
      amountPaid: 0,
      status: 'not_started',
    }))
    clone.itinerary = (clone.itinerary || []).map(d => ({
      ...d,
      id: generateId(),
      date: '',
    }))
    clone.packingList = (clone.packingList || []).map(p => ({ ...p, packed: false, packedBy: null }))
    clone.memberIds = uid ? [uid] : []
    clone.travelerIds = profileId ? [profileId] : []
    return { ...state, trips: { ...state.trips, [newId]: clone }, activeTripId: newId }
  },

  // Applies server versions of trips, rebasing unsaved local edits on top.
  //   trips      — { id: server trip }
  //   bases      — optional { id: trip } common ancestor to merge from, for when
  //                it differs from the last applied server version (see tripSync)
  //   deletedIds — trips that are gone from the server
  // `state.syncBase` holds the last server version of each trip. It lives in
  // state so that a trip and the version it was edited from always change
  // together. Preserves activeTripId if that trip still exists.
  SET_TRIPS_FROM_FIRESTORE: (state, payload) => {
    const { trips: newTrips = {}, bases = {}, deletedIds = [] } = payload

    const mergedTrips = { ...state.trips }
    const documentsByTrip = { ...(state.documentsByTrip || {}) }
    const syncBase = { ...(state.syncBase || {}) }

    Object.entries(newTrips).forEach(([id, serverTrip]) => {
      const remote = normalizeTrip(serverTrip)
      const base = bases[id] || syncBase[id]
      const current = state.trips[id]
      const local = current && withDocuments(current, state.documentsByTrip?.[id])
      const next = local && base ? mergeTrip(base, local, remote) : remote
      // Keep object identity when nothing changed so the UI doesn't re-render
      if (!local || !deepEqual(local, next)) {
        mergedTrips[id] = next
        if (next.documents && typeof next.documents === 'object') {
          documentsByTrip[id] = next.documents
        }
      }
      // A copy, so that code mutating a trip in place can't alter its base too
      syncBase[id] = copyForSync(remote)
    })
    deletedIds.forEach(id => {
      delete mergedTrips[id]
      delete documentsByTrip[id]
      delete syncBase[id]
    })

    const ids = Object.keys(mergedTrips)
    const currentActiveId = state.activeTripId
    let newActiveId = currentActiveId && mergedTrips[currentActiveId] ? currentActiveId : null

    if (!newActiveId && ids.length > 0) {
      const priorityMap = { ongoing: 4, upcoming: 3, completed: 2, archived: 1 }
      const sortedIds = ids.sort((a, b) => {
        const statusA = getEffectiveStatus(mergedTrips[a])
        const statusB = getEffectiveStatus(mergedTrips[b])
        return (priorityMap[statusB] || 0) - (priorityMap[statusA] || 0)
      })
      newActiveId = sortedIds[0]
    }

    return { ...state, trips: mergedTrips, documentsByTrip, syncBase, activeTripId: newActiveId }
  },
}
