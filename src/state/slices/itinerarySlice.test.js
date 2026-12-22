import { describe, it, expect } from 'vitest'
import { itineraryCases } from './itinerarySlice'

const act = (id, time, endTime, extra) => ({ id, name: id, time, endTime, duration: 60, ...extra })
const makeState = () => ({
  activeTripId: 't1',
  trips: {
    t1: {
      id: 't1',
      travelerIds: ['ann', 'ben'],
      destinations: [{ city: 'Tokyo' }],
      itinerary: [
        { id: 'd1', dayNumber: 1, activities: [act('a', '09:00', '10:00'), act('b', '14:00', '15:00')] },
        { id: 'd2', dayNumber: 2, activities: [act('c', '11:00', '12:00')] },
        { id: 'd3', dayNumber: 3, activities: [] },
      ],
    },
  },
})
const run = (type, payload, state = makeState()) => itineraryCases[type](state, payload).trips.t1.itinerary
const names = (day) => day.activities.map(a => a.name)
const add = (activity, extra) => run('ADD_ACTIVITY', { dayId: 'd1', activity, ...extra })[0].activities

describe('days', () => {
  it('adds a day at the end', () => {
    expect(run('ADD_DAY', { location: 'Osaka' }).at(-1)).toMatchObject({ dayNumber: 4, location: 'Osaka', activities: [] })
  })

  it('renumbers the rest after a removal or a reorder', () => {
    expect(run('REMOVE_DAY', 'd1').map(d => [d.id, d.dayNumber])).toEqual([['d2', 1], ['d3', 2]])
    expect(run('REORDER_DAYS', { fromIndex: 2, toIndex: 0 }).map(d => [d.id, d.dayNumber]))
      .toEqual([['d3', 1], ['d1', 2], ['d2', 3]])
  })
})

describe('ADD_ACTIVITY', () => {
  it('sorts by time, includes everyone and works out the end time', () => {
    const list = add({ name: 'Lunch', time: '13:00', duration: 45 })
    expect(list.map(a => a.name)).toEqual(['a', 'Lunch', 'b'])
    expect(list[1]).toMatchObject({ endTime: '13:45', participantIds: ['ann', 'ben'] })
  })

  it('keeps an explicit end time and explicit participants', () => {
    expect(add({ name: 'Lunch', time: '13:00', endTime: '13:20', participantIds: ['ben'] })[1])
      .toMatchObject({ endTime: '13:20', participantIds: ['ben'] })
  })

  it('stays where it was inserted', () => {
    const between = add({}, { index: 1 })
    expect(between.map(a => a.name)).toEqual(['a', 'New Activity', 'b'])
    expect(between[1]).toMatchObject({ time: '10:00', endTime: '11:00' })
    expect(add({}, { index: 0 }).map(a => a.name)).toEqual(['New Activity', 'a', 'b'])
  })

  it('gives activities added in the same instant different ids', () => {
    const state = itineraryCases.ADD_ACTIVITY(makeState(), { dayId: 'd3', activity: { name: 'x' } })
    const [x, y] = run('ADD_ACTIVITY', { dayId: 'd3', activity: { name: 'y' } }, state)[2].activities
    expect(x.id).not.toBe(y.id)
  })
})

describe('UPDATE_ACTIVITY', () => {
  const update = (updates) => run('UPDATE_ACTIVITY', { dayId: 'd1', activityId: 'a', updates })[0].activities[0]

  it('keeps start, end and duration consistent', () => {
    expect(update({ time: '10:30' })).toMatchObject({ endTime: '11:30', duration: 60 })
    expect(update({ duration: 90 })).toMatchObject({ time: '09:00', endTime: '10:30' })
    expect(update({ endTime: '09:20' })).toMatchObject({ time: '09:00', duration: 20 })
  })
})

describe('moving activities', () => {
  it('reorders within a day by swapping time slots', () => {
    const [day] = run('REORDER_ACTIVITIES', { dayId: 'd1', fromIndex: 1, toIndex: 0 })
    expect(day.activities.map(a => [a.name, a.time])).toEqual([['b', '09:00'], ['a', '14:00']])
  })

  it('moves to another day at the drop position', () => {
    const [d1, d2] = run('MOVE_ACTIVITY_BETWEEN_DAYS', { fromDayId: 'd1', toDayId: 'd2', activityId: 'b', toIndex: 0 })
    expect(names(d1)).toEqual(['a'])
    expect(names(d2)).toEqual(['b', 'c'])
  })

  it('changes nothing when the activity no longer exists', () => {
    const state = makeState()
    expect(run('MOVE_ACTIVITY_BETWEEN_DAYS', { fromDayId: 'd1', toDayId: 'd2', activityId: 'gone' }, state))
      .toBe(state.trips.t1.itinerary)
  })

  it('deletes only the chosen activity', () => {
    expect(names(run('DELETE_ACTIVITY', { dayId: 'd1', activityId: 'a' })[0])).toEqual(['b'])
  })
})

describe('BATCH_ADD_ACTIVITIES', () => {
  it('adds to an existing day in time order', () => {
    const [d1] = run('BATCH_ADD_ACTIVITIES', { dayNumber: 1, activities: [{ name: 'Museum', time: '11:00 AM' }] })
    expect(names(d1)).toEqual(['a', 'Museum', 'b'])
    expect(d1.activities[1]).toMatchObject({ time: '11:00', endTime: '12:00' })
  })

  it('creates the day when it does not exist', () => {
    expect(run('BATCH_ADD_ACTIVITIES', { dayNumber: 4, location: 'Osaka', activities: [{ name: 'Castle' }] }).at(-1))
      .toMatchObject({ dayNumber: 4, location: 'Osaka' })
  })
})
