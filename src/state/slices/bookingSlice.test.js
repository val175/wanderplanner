import { describe, it, expect } from 'vitest'
import { bookingCases } from './bookingSlice'

function makeState(bookings = []) {
  return {
    activeTripId: 't1',
    trips: {
      t1: {
        id: 't1',
        currency: 'PHP',
        travelerIds: ['ann', 'ben'],
        bookings,
        budget: [
          { id: 'b1', name: 'Flights', max: 1000, actual: 0 },
          { id: 'b2', name: 'Hotels', max: 800, actual: 0 },
        ],
        spendingLog: [],
      },
    },
  }
}
const flight = { id: 'k1', name: 'MNL→TYO', category: 'flight', status: 'requested', cost: 300 }
const trip = (state) => state.trips.t1
const actual = (state, name) => trip(state).budget.find(b => b.name === name).actual
const run = (state, type, payload) => bookingCases[type](state, payload)
const confirm = (state) => run(state, 'SET_BOOKING_STATUS', { id: 'k1', status: 'confirmed', actorId: 'ann' })

describe('ADD_BOOKING', () => {
  it('fills defaults and puts the newest booking first', () => {
    const state = run(makeState([flight]), 'ADD_BOOKING', { name: 'Hostel', category: 'lodging' })
    expect(trip(state).bookings.map(b => b.name)).toEqual(['Hostel', 'MNL→TYO'])
    expect(trip(state).bookings[0]).toMatchObject({ status: 'not_started', currency: 'PHP', travelerIds: [], paxCount: 2 })
  })

  it('counts only the chosen travelers for a sub-group booking', () => {
    const state = run(makeState(), 'ADD_BOOKING', { name: 'Tour', travelerIds: ['ben', 'ben', null] })
    expect(trip(state).bookings[0]).toMatchObject({ travelerIds: ['ben'], paxCount: 1 })
  })

  it('logs the expense when added as already confirmed', () => {
    const state = run(makeState(), 'ADD_BOOKING', { ...flight, status: 'confirmed', actorId: 'ann' })
    expect(actual(state, 'Flights')).toBe(300)
  })
})

describe('a booking and its automatic expense', () => {
  it('logs one expense in the matching budget category when confirmed', () => {
    const state = confirm(makeState([flight]))
    expect(trip(state).spendingLog).toHaveLength(1)
    expect(trip(state).spendingLog[0]).toMatchObject({
      amount: 300, category: 'Flights', paidBy: 'ann', splitBetween: ['ann', 'ben'],
    })
    expect(actual(state, 'Flights')).toBe(300)
    expect(trip(confirm(state)).spendingLog).toHaveLength(1)
  })

  it('removes the expense when un-confirmed', () => {
    const state = run(confirm(makeState([flight])), 'SET_BOOKING_STATUS', { id: 'k1', status: 'cancelled' })
    expect(trip(state).spendingLog).toEqual([])
    expect(actual(state, 'Flights')).toBe(0)
    expect(trip(state).bookings[0]._expenseId).toBeUndefined()
  })

  it('removes the expense when the booking is deleted', () => {
    const state = run(confirm(makeState([flight])), 'DELETE_BOOKING', 'k1')
    expect(trip(state).bookings).toEqual([])
    expect(trip(state).spendingLog).toEqual([])
    expect(actual(state, 'Flights')).toBe(0)
  })

  it('leaves other expenses alone when an unconfirmed booking is deleted', () => {
    const state = makeState([flight])
    trip(state).spendingLog = [{ id: 'x', category: 'Hotels', amount: 50 }]
    expect(trip(run(state, 'DELETE_BOOKING', 'k1')).spendingLog).toHaveLength(1)
  })

  it('follows a changed cost', () => {
    const state = run(confirm(makeState([flight])), 'UPDATE_BOOKING', { id: 'k1', updates: { cost: 450 } })
    expect(trip(state).spendingLog[0].amount).toBe(450)
    expect(actual(state, 'Flights')).toBe(450)
  })

  it('logs the expense when the cost is only filled in after confirming', () => {
    let state = confirm(makeState([{ ...flight, cost: 0 }]))
    expect(trip(state).spendingLog).toEqual([])
    state = run(state, 'UPDATE_BOOKING', { id: 'k1', updates: { cost: 300 }, actorId: 'ben' })
    expect(actual(state, 'Flights')).toBe(300)
  })

  it('removes the expense when the cost is cleared', () => {
    const state = run(confirm(makeState([flight])), 'UPDATE_BOOKING', { id: 'k1', updates: { cost: 0 } })
    expect(trip(state).spendingLog).toEqual([])
  })

  it('keeps an amount someone corrected by hand', () => {
    const state = confirm(makeState([flight]))
    trip(state).spendingLog = [{ ...trip(state).spendingLog[0], amount: 310 }]
    const next = run(state, 'UPDATE_BOOKING', { id: 'k1', updates: { cost: 450 } })
    expect(trip(next).spendingLog[0].amount).toBe(310)
  })

  it('does not bring back an expense someone deleted', () => {
    const state = confirm(makeState([flight]))
    trip(state).spendingLog = []
    const next = run(state, 'UPDATE_BOOKING', { id: 'k1', updates: { cost: 450 } })
    expect(trip(next).spendingLog).toEqual([])
  })

  it('leaves the budget alone for unrelated edits', () => {
    const state = confirm(makeState([flight]))
    const next = run(state, 'UPDATE_BOOKING', { id: 'k1', updates: { name: 'Renamed' } })
    expect(trip(next).budget).toBe(trip(state).budget)
  })
})
