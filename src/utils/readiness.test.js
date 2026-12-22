import { describe, it, expect } from 'vitest'
import { getReadinessLabel } from './readiness'

const label = (trip) => getReadinessLabel(trip, '2026-06-10').text

describe('getReadinessLabel', () => {
  it('is only "On track" when something is done and nothing is late', () => {
    expect(label({})).toBe('Not started')
    expect(label({ todos: [{ done: true }, { done: false, dueDate: '2026-06-10' }] })).toBe('On track')
  })

  it('counts late to-dos and bookings, ignoring finished or cancelled ones', () => {
    expect(label({
      todos: [{ done: false, dueDate: '2026-06-09' }, { done: true, dueDate: '2026-06-01' }],
      bookings: [
        { status: 'requested', bookByDate: '2026-06-01' },
        { status: 'confirmed', bookByDate: '2026-06-01' },
        { status: 'cancelled', bookByDate: '2026-06-01' },
      ],
    })).toBe('2 overdue')
  })

  it('is "Ready!" when everything is done', () => {
    expect(label({ todos: [{ done: true }], bookings: [{ status: 'confirmed' }], packingList: [{ packed: true }] })).toBe('Ready!')
  })
})
