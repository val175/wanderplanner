import { generateId, localISODate } from '../../utils/helpers'
import { updateTrip, STATUS_CYCLE } from '../reducerUtils'
import { recomputeBudgetActuals, resolveToBudgetName } from '../../utils/budgetActuals'

function normalizeTravelerIds(trip, booking = {}) {
  const explicit = Array.isArray(booking.travelerIds)
    ? booking.travelerIds.filter(Boolean)
    : []
  if (explicit.length > 0) return Array.from(new Set(explicit))
  const tripIds = Array.isArray(trip.travelerIds) && trip.travelerIds.length > 0
    ? trip.travelerIds
    : Array.isArray(trip.travelersSnapshot)
      ? trip.travelersSnapshot.map(person => person.id || person.uid).filter(Boolean)
      : []
  return Array.from(new Set(tripIds.filter(Boolean)))
}

/**
 * Unifies booking-budget synchronization logic.
 * Adds, updates or removes the booking's expense as its status and cost change.
 * Modifies nextBooking (if needed) and returns updated trip fields.
 */
export function syncBookingBudget(trip, prev, next, actorId = null) {
  const costOf = (b) => Number(b?.cost || b?.amountPaid || 0)
  let spendingLog = trip.spendingLog || []

  const wasConfirmed = prev?.status === 'confirmed'
  const isConfirmed = next.status === 'confirmed'
  const cost = costOf(next)
  const costChanged = cost !== costOf(prev)
  const expense = prev?._expenseId && spendingLog.find(s => s.id === prev._expenseId)

  if (wasConfirmed && prev._expenseId && (!isConfirmed || (costChanged && cost <= 0))) {
    // No longer confirmed, or no longer costs anything
    spendingLog = spendingLog.filter(s => s.id !== prev._expenseId)
    delete next._expenseId
  } else if (wasConfirmed && isConfirmed && expense) {
    // Follow a new cost, unless someone corrected the expense or its split by hand
    const untouched = Number(expense.amount) === costOf(prev) && !Object.keys(expense.splits || {}).length
    if (costChanged && untouched) {
      spendingLog = spendingLog.map(s => s.id === expense.id ? { ...s, amount: cost } : s)
    }
  } else if (isConfirmed && cost > 0 && (!wasConfirmed || (costChanged && !prev._expenseId))) {
    const travelerIds = normalizeTravelerIds(trip, next)
    const id = `booking-${next.id}`
    spendingLog = [...spendingLog.filter(s => s.id !== id), {
      id,
      description: next.name || 'Booking',
      amount: cost,
      category: resolveToBudgetName(next.category || 'Other', trip.budget),
      paidBy: actorId || trip.travelerIds?.[0] || '',
      splitBetween: travelerIds,
      travelerIds,
      paxCount: Number(next.paxCount || travelerIds.length || trip.travelers || 1),
      splits: {},
      splitMode: 'equal',
      date: localISODate(),
      source: 'booking',
    }]
    next._expenseId = id
  }

  return withSpendingLog(trip, spendingLog)
}

/** The spending log and budget totals to store after the log changed. */
function withSpendingLog(trip, spendingLog) {
  if (spendingLog === trip.spendingLog) return { spendingLog, budget: trip.budget || [] }
  const next = recomputeBudgetActuals({ ...trip, spendingLog })
  return { spendingLog: next.spendingLog, budget: next.budget || [] }
}

export const bookingCases = {
  ADD_BOOKING: (state, payload) => {
    const activeTripId = state.activeTripId
    return updateTrip(state, activeTripId, trip => {
      const travelerIds = normalizeTravelerIds(trip, payload)
      const next = {
        id: payload.id || generateId(),
        status: 'not_started',
        priority: false,
        amountPaid: 0,
        confirmationNumber: '',
        currency: trip.currency,
        ...payload,
      }
      // Empty array = whole group (default). Explicit subset = sub-group booking.
      next.travelerIds = Array.isArray(payload.travelerIds)
        ? Array.from(new Set(payload.travelerIds.filter(Boolean)))
        : []
      next.paxCount = next.travelerIds.length > 0
        ? next.travelerIds.length
        : Number(trip.travelers || normalizeTravelerIds(trip, {}).length || 1)
      next.seriesId = payload.seriesId || null
      const { spendingLog, budget } = syncBookingBudget(trip, null, next, payload.actorId)
      return { ...trip, bookings: [next, ...trip.bookings], spendingLog, budget }
    })
  },

  UPDATE_BOOKING: (state, payload) => {
    const activeTripId = state.activeTripId
    return updateTrip(state, activeTripId, trip => {
      const prev = trip.bookings.find(b => b.id === payload.id)
      if (!prev) return trip
      const next = {
        ...prev,
        ...payload.updates,
      }
      if (payload.updates?.travelerIds !== undefined) {
        next.travelerIds = Array.isArray(payload.updates.travelerIds)
          ? Array.from(new Set(payload.updates.travelerIds.filter(Boolean)))
          : []
      }
      if (payload.updates?.paxCount !== undefined) {
        next.paxCount = Number(payload.updates.paxCount) || 0
      } else {
        const travelerIds = normalizeTravelerIds(trip, next)
        next.paxCount = Number(next.paxCount || travelerIds.length || trip.travelers || 1)
      }
      const { spendingLog, budget } = syncBookingBudget(trip, prev, next, payload.actorId)
      const bookings = trip.bookings.map(b => b.id === payload.id ? next : b)
      return { ...trip, bookings, spendingLog, budget }
    })
  },

  DELETE_BOOKING: (state, payload) => {
    const activeTripId = state.activeTripId
    return updateTrip(state, activeTripId, trip => {
      const expenseId = trip.bookings.find(b => b.id === payload)?._expenseId
      return {
        ...trip,
        bookings: trip.bookings.filter(b => b.id !== payload),
        // Its automatic expense goes with it, as when it's un-confirmed
        ...(expenseId && withSpendingLog(trip, (trip.spendingLog || []).filter(s => s.id !== expenseId))),
      }
    })
  },

  CYCLE_BOOKING_STATUS: (state, payload) => {
    const activeTripId = state.activeTripId
    return updateTrip(state, activeTripId, trip => {
      const prev = trip.bookings.find(b => b.id === payload.id)
      if (!prev) return trip
      const currentIndex = STATUS_CYCLE.indexOf(prev.status)
      const nextStatus = STATUS_CYCLE[(currentIndex + 1) % STATUS_CYCLE.length]
      const next = { ...prev, status: nextStatus }
      const { spendingLog, budget } = syncBookingBudget(trip, prev, next, payload.actorId)
      const bookings = trip.bookings.map(b => b.id === payload.id ? next : b)
      return { ...trip, bookings, spendingLog, budget }
    })
  },

  SET_BOOKING_STATUS: (state, payload) => {
    const activeTripId = state.activeTripId
    return updateTrip(state, activeTripId, trip => {
      const prev = trip.bookings.find(b => b.id === payload.id)
      if (!prev) return trip
      const next = { ...prev, status: payload.status }
      const { spendingLog, budget } = syncBookingBudget(trip, prev, next, payload.actorId)
      const bookings = trip.bookings.map(b => b.id === payload.id ? next : b)
      return { ...trip, bookings, spendingLog, budget }
    })
  },

  ADD_BOOKING_COMMENT: (state, payload) => {
    const activeTripId = state.activeTripId
    return updateTrip(state, activeTripId, trip => ({
      ...trip,
      bookings: trip.bookings.map(b => {
        if (b.id !== payload.bookingId) return b
        if (!payload.text?.trim()) return b
        const comment = {
          id: generateId(),
          authorId: payload.actorId || null,
          text: payload.text.trim(),
          mentions: Array.isArray(payload.mentions) ? payload.mentions : [],
          timestamp: new Date().toISOString(),
          likes: [],
          replies: [],
        }
        return { ...b, comments: [...(b.comments || []), comment] }
      }),
    }))
  },

  UPDATE_BOOKING_COMMENT: (state, payload) => {
    const activeTripId = state.activeTripId
    return updateTrip(state, activeTripId, trip => ({
      ...trip,
      bookings: trip.bookings.map(b =>
        b.id !== payload.bookingId ? b : {
          ...b,
          comments: (b.comments || []).map(c =>
            c.id === payload.commentId
              ? {
                  ...c,
                  text: payload.text !== undefined ? payload.text.trim() : c.text,
                  likes: payload.likes !== undefined ? payload.likes : (c.likes || []),
                  replies: payload.replies !== undefined ? payload.replies : (c.replies || []),
                }
              : c
          ),
        }
      ),
    }))
  },

  DELETE_BOOKING_COMMENT: (state, payload) => {
    const activeTripId = state.activeTripId
    return updateTrip(state, activeTripId, trip => ({
      ...trip,
      bookings: trip.bookings.map(b =>
        b.id !== payload.bookingId ? b : {
          ...b,
          comments: (b.comments || []).filter(c => c.id !== payload.commentId),
        }
      ),
    }))
  },
}
