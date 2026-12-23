import { describe, it, expect, vi } from 'vitest'
import { tripReducer, ACTIONS } from '../tripReducer'

vi.mock('../../utils/tripStatus', () => ({ getEffectiveStatus: () => 'upcoming' }))

describe('DUPLICATE_TRIP', () => {
  const state = {
    activeTripId: 't1',
    syncBase: {},
    trips: {
      t1: {
        id: 't1', name: 'Japan', shareId: 'secret', joinedWithShareId: 'secret', lastSaves: { ben: 'x' },
        memberIds: ['ann', 'ben'], travelerIds: ['ann', 'ben'], travelers: 2,
        travelersSnapshot: [{ id: 'ann', name: 'Ann' }, { id: 'ben', name: 'Ben' }],
        itinerary: [{ id: 'd1', activities: [{ id: 'a1', name: 'Ramen' }] }],
      },
    },
    documentsByTrip: { t1: { doc1: { id: 'doc1', tripId: 't1', title: 'Visa', storagePath: 'uploads/t1/visa.pdf', downloadUrl: 'https://x/visa.pdf' } } },
  }
  const next = tripReducer(state, { type: ACTIONS.DUPLICATE_TRIP, payload: { id: 't1', userId: 'ann' } })
  const copy = next.trips[next.activeTripId]

  it('copies the plan but only the person copying', () => {
    expect(copy.name).toBe('Japan (Copy)')
    expect(copy.itinerary).toEqual(state.trips.t1.itinerary)
    expect(copy).toMatchObject({ memberIds: ['ann'], travelerIds: ['ann'], travelers: 1, shareId: null })
    expect(copy.travelersSnapshot.map(t => t.id)).toEqual(['ann'])
    expect(copy).not.toHaveProperty('joinedWithShareId')
    expect(copy).not.toHaveProperty('lastSaves')
  })

  it('leaves the original and its files alone when a document is deleted from the copy', () => {
    const doc = next.documentsByTrip[copy.id].doc1
    expect(doc).toMatchObject({ tripId: copy.id, storagePath: '', downloadUrl: 'https://x/visa.pdf' })
    const after = tripReducer(next, { type: ACTIONS.DELETE_DOCUMENT, payload: { id: doc.id, tripId: doc.tripId } })
    expect(after.documentsByTrip[copy.id]).toEqual({})
    expect(after.documentsByTrip.t1).toEqual(state.documentsByTrip.t1)
    expect(after.trips.t1).toEqual(state.trips.t1)
  })
})
