import { describe, it, expect } from 'vitest'
import { tripReducer, ACTIONS } from './tripReducer'

const trip = {
  id: 't1',
  travelerIds: ['ann'],
  todos: [{ id: 'x', text: 'Visa' }, { id: 'y', text: 'Insurance' }, { id: 'z', text: 'SIM' }],
  itinerary: [{ id: 'd1', dayNumber: 1, activities: [{ id: 'a', name: 'Museum' }, { id: 'b', name: 'Dinner' }] }],
  bookings: [{ id: 'k', category: 'flight', status: 'requested', cost: 300 }],
  budget: [{ id: 'b1', name: 'Flights', actual: 0 }],
  spendingLog: [],
}
const start = { activeTripId: 't1', trips: { t1: trip } }
const run = (state, type, payload) => tripReducer(state, { type, payload })
const deleteAndUndo = (state, action, between = s => s) =>
  run(between(tripReducer(state, action)), ACTIONS.UNDO_TRIP_ACTION, { before: state.trips.t1, action })

describe('UNDO_TRIP_ACTION', () => {
  it('puts a deleted item back in its place', () => {
    const next = deleteAndUndo(start, { type: ACTIONS.DELETE_TODO, payload: 'y' })
    expect(next.trips.t1.todos).toEqual(trip.todos)
  })

  it('keeps edits made after the delete', () => {
    const next = deleteAndUndo(start, { type: ACTIONS.DELETE_TODO, payload: 'y' }, s =>
      run(run(s, ACTIONS.UPDATE_TODO, { id: 'x', updates: { text: 'Visa done' } }), ACTIONS.ADD_TODO, { id: 'n', text: 'New' }))
    expect(next.trips.t1.todos.map(t => t.text)).toEqual(['Visa done', 'Insurance', 'SIM', 'New'])
  })

  it('restores an activity inside a day', () => {
    const next = deleteAndUndo(start, { type: ACTIONS.DELETE_ACTIVITY, payload: { dayId: 'd1', activityId: 'a' } })
    expect(next.trips.t1.itinerary).toEqual(trip.itinerary)
  })

  it('restores a booking together with its expense', () => {
    const confirmed = run(start, ACTIONS.SET_BOOKING_STATUS, { id: 'k', status: 'confirmed', actorId: 'ann' })
    const next = deleteAndUndo(confirmed, { type: ACTIONS.DELETE_BOOKING, payload: 'k' })
    expect(next.trips.t1).toEqual(confirmed.trips.t1)
    expect(next.trips.t1.budget[0].actual).toBe(300)
  })

  it('works on the trip it came from after switching trips', () => {
    const action = { type: ACTIONS.DELETE_TODO, payload: 'y' }
    const next = deleteAndUndo(start, action, s => ({ ...s, activeTripId: 't2', trips: { ...s.trips, t2: { id: 't2', todos: [] } } }))
    expect(next.trips.t1.todos).toHaveLength(3)
    expect(next.trips.t2.todos).toEqual([])
  })
})
