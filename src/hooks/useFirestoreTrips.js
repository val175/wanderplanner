import { useState, useReducer, useEffect, useRef, useCallback } from 'react'
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  deleteDoc,
  serverTimestamp,
  query,
  where,
  updateDoc,
  arrayUnion,
  runTransaction,
} from 'firebase/firestore'
import { db } from '../firebase/config'
import { tripReducer, ACTIONS } from '../state/tripReducer'
import { DEFAULT_TRIP } from '../data/defaultTrip'
import { generateId } from '../utils/helpers'
import { parseTripPath } from '../utils/urlState'
import { createTripSync } from '../sync/tripSync'
import { createOutbox } from '../sync/outbox'

const STORAGE_KEY = 'wanderplan_data'
const REVERSE_MIGRATION_FLAG = 'wanderplan_root_migrated'

// Captured once at module load, before any effect can rewrite the URL.
// ?trip=<shareId> is the invite entry point (see useShareTrip).
const INITIAL_SHARE_ID = new URLSearchParams(window.location.search).get('trip')

function getInitialState() {
  let darkMode = false
  let aiViewMode = 'floating'
  let aiOpen = false
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      darkMode = parsed.darkMode || false
      aiViewMode = parsed.aiViewMode || 'floating'
      aiOpen = false
    }
  } catch { /* ignore */ }

  // Deep link: /trips/:tripId/:tab seeds navigation before first render.
  // SET_TRIPS_FROM_FIRESTORE validates the tripId once data arrives and
  // falls back to its priority pick when the trip doesn't exist.
  const deepLink = parseTripPath(window.location.pathname)

  return {
    trips: {},
    documentsByTrip: {},
    syncBase: {},
    activeTripId: deepLink?.tripId || null,
    activeTab: deepLink?.tab || 'overview',
    sidebarOpen: false,
    aiViewMode,
    aiOpen,
    darkMode,
    toast: { message: '', type: 'success', visible: false },
  }
}

// ── Shared Root Trips Reference ─────────────────────────────────────────────
const tripsRef = collection(db, 'trips')

// ── Migration Helper: No-op (migration complete) ─────────────────────────────
// All trips are now in the root /trips collection. The old user-scoped
// users/{uid}/trips path is no longer used or readable by Firestore rules.
async function migrateToSharedRoot(userId) {
  // Always mark migration as done — nothing to migrate
  localStorage.setItem(REVERSE_MIGRATION_FLAG, 'true')
  return false
}

// ── Firestore access for tripSync ────────────────────────────────────────────
function readTrip(docSnap) {
  // 'estimate' keeps _updatedAt usable while our own write is still pending
  const { _updatedAt, ...trip } = docSnap.data({ serverTimestamps: 'estimate' })
  return { trip, version: _updatedAt?.toMillis?.() ?? 0 }
}

const tripIO = {
  isOnline: () => navigator.onLine !== false,
  create: (id, trip) =>
    setDoc(doc(tripsRef, id), { ...trip, _updatedAt: serverTimestamp() }, { merge: true }),
  queue: (id, fields) =>
    updateDoc(doc(tripsRef, id), { ...fields, _updatedAt: serverTimestamp() }),
  transact: (id, fn) => runTransaction(db, async (tx) => {
    const ref = doc(tripsRef, id)
    const snap = await tx.get(ref)
    const { trip, version } = snap.exists() ? readTrip(snap) : { trip: null, version: 0 }
    const fields = fn(trip, version)
    if (fields) tx.update(ref, { ...fields, _updatedAt: serverTimestamp() })
  }),
}

// ── Main hook ────────────────────────────────────────────────────────────────
export function useFirestoreTrips(userId) {
  const [state, dispatch] = useReducer(tripReducer, null, getInitialState)
  const [firestoreLoading, setFirestoreLoading] = useState(true)
  const [pendingInvite, setPendingInvite] = useState(null)
  const stateRef = useRef(state)
  const syncRef = useRef(null)

  // ── 0. Outbound sync: local state → Firestore (see sync/tripSync) ─────────
  // Declared before the listener so the engine exists when snapshots arrive.
  useEffect(() => {
    if (!userId) return
    const sync = createTripSync({
      io: { ...tripIO, outbox: createOutbox(userId) },
      userId,
      getState: () => stateRef.current,
      applyRemote: (payload) => dispatch({ type: ACTIONS.SET_TRIPS_FROM_FIRESTORE, payload }),
      onError: (err) => {
        console.error('[Wanderplan] Saving trip failed:', err)
        dispatch({
          type: ACTIONS.SHOW_TOAST,
          payload: { message: "Your last change couldn't be saved. Check your connection and edit again to retry.", type: 'error' },
        })
      },
    })
    syncRef.current = sync

    const flush = () => sync.flush()
    const flushWhenHidden = () => { if (document.visibilityState === 'hidden') sync.flush() }
    window.addEventListener('online', flush)
    document.addEventListener('visibilitychange', flushWhenHidden)
    return () => {
      window.removeEventListener('online', flush)
      document.removeEventListener('visibilitychange', flushWhenHidden)
      sync.stop()
      syncRef.current = null
    }
  }, [userId])

  useEffect(() => {
    stateRef.current = state
    syncRef.current?.localChanged()
  }, [state.trips, state.documentsByTrip, state.syncBase])

  // ── 1. Real-time listener: Shared Root → local state ─────────────────────
  useEffect(() => {
    if (!userId) return

    // Query for trips where the current user is a member
    const q = query(tripsRef, where('memberIds', 'array-contains', userId))

    let knownIds = null // trip ids in the previous snapshot; null before the first

    const unsubscribe = onSnapshot(
      q,
      async (snapshot) => {
        const tripsFromFirestore = {}
        const deletedIds = []
        snapshot.forEach((docSnap) => {
          const { trip, version } = readTrip(docSnap)
          if (trip.deletedAt) {
            deletedIds.push(docSnap.id)
            return
          }
          tripsFromFirestore[docSnap.id] = { trip, version }
        })

        const isFirstLoad = !knownIds?.length

        // Handle migration and seeding on first load
        if (isFirstLoad && Object.keys(tripsFromFirestore).length === 0) {
          const migrated = await migrateToSharedRoot(userId)
          if (migrated) return // onSnapshot will fire again

          // Arriving via an invite link? Don't seed a default trip — the
          // user is here to join an existing one.
          if (INITIAL_SHARE_ID) {
            setFirestoreLoading(false)
            return
          }

          // No data anywhere — seed with default trip
          const newId = generateId()
          await setDoc(doc(tripsRef, newId), {
            ...DEFAULT_TRIP,
            id: newId,
            memberIds: [userId],
            travelerIds: [userId],
            _updatedAt: serverTimestamp(),
          })
          return
        }

        // Trips that disappeared since the last snapshot
        knownIds?.forEach(id => {
          if (!tripsFromFirestore[id]) deletedIds.push(id)
        })
        knownIds = Object.keys(tripsFromFirestore)

        syncRef.current?.receive(tripsFromFirestore, deletedIds)
        setFirestoreLoading(false)
      },
      (error) => {
        console.error('[Wanderplan] Firestore listener error:', error)
        setFirestoreLoading(false)
      }
    )

    return unsubscribe
  }, [userId])

  // ── 1b. Share-link resolution: ?trip=<shareId> on page load ────────────────
  // Resolved via the shareLinks/{shareId} capability doc — non-members have
  // no read access to /trips, so the invite preview comes from the snapshot
  // stored alongside the link (see useShareTrip.buildShareSnapshot).
  const shareHandledRef = useRef(false)
  useEffect(() => {
    if (!userId || firestoreLoading) return // wait for trips to load

    const shareId = INITIAL_SHARE_ID
    if (!shareId || shareHandledRef.current) return
    shareHandledRef.current = true

    // Strip the parameter from the address bar (keeps the path intact)
    const cleaned = new URLSearchParams(window.location.search)
    cleaned.delete('trip')
    const rest = cleaned.toString()
    window.history.replaceState({}, '', window.location.pathname + (rest ? `?${rest}` : ''))

      ; (async () => {
        try {
          // Check if the trip is already in local state first (already a member)
          const localMatch = Object.values(state.trips).find(t => t.shareId === shareId)
          if (localMatch) {
            dispatch({ type: ACTIONS.SET_ACTIVE_TRIP, payload: localMatch.id })
            return
          }

          const linkSnap = await getDoc(doc(db, 'shareLinks', shareId))
          if (!linkSnap.exists()) {
            console.warn('[Wanderplan] Share link not found or revoked:', shareId)
            dispatch({ type: ACTIONS.SHOW_TOAST, payload: { message: 'This invite link is invalid or was revoked. Ask for a fresh one!', type: 'warning' } })
            return
          }

          const link = linkSnap.data()
          // Already a member of the referenced trip? Just switch to it.
          if (state.trips[link.tripId]) {
            dispatch({ type: ACTIONS.SET_ACTIVE_TRIP, payload: link.tripId })
            return
          }

          setPendingInvite({ id: link.tripId, shareId, ...link })
        } catch (err) {
          console.error('[Wanderplan] Share link resolution failed:', err)
        }
      })()
  }, [userId, firestoreLoading])

  const acceptInvite = useCallback(async () => {
    if (!pendingInvite || !userId) return
    try {
      const tripRef = doc(db, 'trips', pendingInvite.id)

      // Step 1 — the join. This is the ONLY write security rules allow a
      // non-member to make: append your own uid to memberIds/travelerIds.
      // arrayUnion keeps the diff minimal so the rule's affectedKeys check passes.
      const join = { memberIds: arrayUnion(userId), travelerIds: arrayUnion(userId) }
      try {
        // Rules check this against the trip's shareId as proof we hold the invite
        await updateDoc(tripRef, { ...join, joinedWithShareId: pendingInvite.shareId })
      } catch (err) {
        if (err?.code !== 'permission-denied') throw err
        // Rules deployed before 2026-12 reject the extra field. Remove this
        // fallback once the current firestore.rules are live.
        await updateDoc(tripRef, join)
      }

      // Step 2 — now a member, read the full trip.
      const tripSnap = await getDoc(tripRef)
      if (!tripSnap.exists()) throw new Error('Trip vanished after join')
      const { _updatedAt, ...tripData } = tripSnap.data()

      // Step 3 — member-level cleanup: traveler count + snapshot visibility.
      let newSnapshot = tripData.travelersSnapshot || []
      try {
        const profSnap = await getDoc(doc(db, 'users', userId, 'profile', 'data'))
        if (profSnap.exists() && !newSnapshot.some(s => s.id === userId)) {
          const p = profSnap.data()
          newSnapshot = [...newSnapshot, {
            id: userId,
            name: p.name || 'Traveler',
            avatar: p.customPhoto || p.photo || null
          }]
        }
      } catch (err) {
        console.warn('[Wanderplan] Failed to prefetch joining user profile:', err)
      }

      const travelersCount = Math.max((tripData.travelerIds || []).length, 1)
      await updateDoc(tripRef, {
        travelers: travelersCount,
        travelersSnapshot: newSnapshot
      })

      const updatedTrip = { ...tripData, id: pendingInvite.id, travelers: travelersCount, travelersSnapshot: newSnapshot }

      // Inject into local state immediately so UI doesn't blink while waiting for
      // the listener. Applied as a server version so it isn't saved back.
      dispatch({ type: ACTIONS.SET_TRIPS_FROM_FIRESTORE, payload: { trips: { [pendingInvite.id]: updatedTrip } } })
      dispatch({ type: ACTIONS.SET_ACTIVE_TRIP, payload: pendingInvite.id })
      dispatch({ type: ACTIONS.SHOW_TOAST, payload: { message: 'You joined the trip!', type: 'success' } })
      setPendingInvite(null)
    } catch (err) {
      console.error('[Wanderplan] Accept invite failed:', err)
      dispatch({ type: ACTIONS.SHOW_TOAST, payload: { message: 'Failed to join trip', type: 'error' } })
      setPendingInvite(null)
    }
  }, [pendingInvite, userId])

  const declineInvite = useCallback(() => {
    setPendingInvite(null)
  }, [])

  // ── 2. Dark mode ─────────────────────────────────────────────────────────
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.darkMode)
    const themeColor = state.darkMode ? '#1A1918' : '#F4F2EF'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor)
    // Persist UI prefs in localStorage (not trip data)
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      const parsed = saved ? JSON.parse(saved) : {}
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...parsed, darkMode: state.darkMode, aiViewMode: state.aiViewMode, aiOpen: state.aiOpen }))
    } catch { /* ignore */ }
  }, [state.darkMode, state.aiViewMode])

  // ── 3. Toast auto-dismiss ────────────────────────────────────────────────
  useEffect(() => {
    if (state.toast.visible) {
      // Toasts with an action button (e.g. Undo) get a longer window
      const ms = state.toast.action ? 6000
        : state.toast.type === 'error' ? 5000 : state.toast.type === 'warning' ? 4000 : 3000
      const timer = setTimeout(() => dispatch({ type: ACTIONS.HIDE_TOAST }), ms)
      return () => clearTimeout(timer)
    }
  }, [state.toast.visible, state.toast.type, state.toast.action])

  // ── Return shape — identical to useTrips so no components need to change ─
  const activeTrip = state.activeTripId ? state.trips[state.activeTripId] : null

  const sortedTrips = Object.values(state.trips).sort((a, b) => {
    if (!a.startDate) return 1
    if (!b.startDate) return -1
    return new Date(a.startDate) - new Date(b.startDate)
  })

  // action: optional { label, onClick } — renders a button in the toast (e.g. Undo)
  const showToast = useCallback((message, type = 'success', action = null) => {
    dispatch({ type: ACTIONS.SHOW_TOAST, payload: { message, type, action } })
  }, [])

  return {
    state, dispatch, activeTrip, sortedTrips,
    showToast, firestoreLoading,
    pendingInvite, acceptInvite, declineInvite
  }
}
// Cache Buster: 1771945353
