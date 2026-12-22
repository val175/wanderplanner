import { describe, it, expect } from 'vitest'
import { mergeTrip, mergeValue, deepEqual, changedFields } from './tripMerge'

const trip = (over = {}) => ({
  id: 't1', name: 'Japan', memberIds: ['ann'], travelerIds: ['ann'],
  todos: [{ id: 'a', text: 'Visa' }, { id: 'b', text: 'Insurance' }],
  itinerary: [{ id: 'd1', dayNumber: 1, activities: [{ id: 'x', name: 'Temple', time: '09:00' }] }],
  budget: [{ id: 'food', name: 'Food', max: 100, actual: 0 }],
  spendingLog: [],
  ...over,
})
const ids = (list) => list.map(i => i.id)

describe('mergeTrip', () => {
  it('keeps items both people added to the same list', () => {
    const base = trip()
    const local = trip({ todos: [...base.todos, { id: 'mine' }] })
    const remote = trip({ todos: [...base.todos, { id: 'theirs' }] })
    expect(ids(mergeTrip(base, local, remote).todos).sort()).toEqual(['a', 'b', 'mine', 'theirs'])
  })

  it('merges edits to different fields of the same nested activity', () => {
    const base = trip()
    const day = (activity) => [{ id: 'd1', dayNumber: 1, activities: [{ id: 'x', name: 'Temple', time: '09:00', ...activity }] }]
    const merged = mergeTrip(base, trip({ itinerary: day({ time: '10:00' }) }), trip({ itinerary: day({ name: 'Shrine' }) }))
    expect(merged.itinerary[0].activities[0]).toEqual({ id: 'x', name: 'Shrine', time: '10:00' })
  })

  it('keeps deletions from either side', () => {
    const base = trip()
    const merged = mergeTrip(base,
      trip({ todos: [base.todos[1]] }),
      trip({ todos: [base.todos[0], { id: 'c' }] }))
    expect(ids(merged.todos)).toEqual(['c'])
  })

  it('keeps my order when I reorder while someone else adds', () => {
    const base = trip()
    const merged = mergeTrip(base,
      trip({ todos: [base.todos[1], base.todos[0]] }),
      trip({ todos: [...base.todos, { id: 'c' }] }))
    expect(ids(merged.todos)).toEqual(['b', 'c', 'a'])
  })

  it('never drops a member who joined meanwhile', () => {
    const merged = mergeTrip(trip(), trip({ name: 'Kyoto' }), trip({ memberIds: ['ann', 'ben'] }))
    expect(merged.memberIds).toEqual(['ann', 'ben'])
    expect(merged.name).toBe('Kyoto')
  })

  it('totals spending logged by both people', () => {
    const spend = (id, amount) => trip({
      spendingLog: [{ id, amount, category: 'Food' }],
      budget: [{ id: 'food', name: 'Food', max: 100, actual: amount }],
    })
    const merged = mergeTrip(trip(), spend('s1', 30), spend('s2', 12))
    expect(merged.spendingLog).toHaveLength(2)
    expect(merged.budget[0].actual).toBe(42)
  })

  it('renumbers days when both people add the next day', () => {
    const base = trip()
    const add = (id) => trip({ itinerary: [...base.itinerary, { id, dayNumber: 2, activities: [] }] })
    expect(mergeTrip(base, add('mine'), add('theirs')).itinerary.map(d => d.dayNumber)).toEqual([1, 2, 3])
  })

  it('does not treat a top-level field missing locally as a deletion', () => {
    const base = trip({ notes: 'hi' })
    const local = trip({ name: 'Kyoto' })
    expect(mergeTrip(base, local, base).notes).toBe('hi')
  })
})

describe('mergeValue', () => {
  it('merges votes as a set, honouring an un-vote', () => {
    expect(mergeValue(['ann'], [], ['ann', 'ben'])).toEqual(['ben'])
    expect(mergeValue(['ann'], ['ann', 'cat'], ['ann', 'ben'])).toEqual(['ann', 'ben', 'cat'])
  })
  it('prefers the local value when both changed the same text', () => {
    expect(mergeValue('a', 'mine', 'theirs')).toBe('mine')
  })
  it('removes map keys deleted locally', () => {
    expect(mergeValue({ a: 1, b: 1 }, { b: 1 }, { a: 1, b: 2 })).toEqual({ b: 2 })
  })
})

describe('changedFields', () => {
  it('returns only changed top-level fields, without undefined', () => {
    expect(changedFields({ a: 1, b: { c: 1 } }, { a: 1, b: { c: 2, d: undefined }, e: undefined })).toEqual({ b: { c: 2 } })
  })
  it('treats undefined and missing keys as equal', () => {
    expect(deepEqual({ a: 1 }, { a: 1, b: undefined })).toBe(true)
  })
})
