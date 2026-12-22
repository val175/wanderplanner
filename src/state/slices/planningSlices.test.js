import { describe, it, expect } from 'vitest'
import { packingCases } from './packingSlice'
import { votingCases } from './votingSlice'
import { citiesCases } from './citiesSlice'
import { todoCases } from './todoSlice'

const run = (cases, trip, type, payload) =>
  cases[type]({ activeTripId: 't1', trips: { t1: { id: 't1', ...trip } } }, payload).trips.t1

describe('packing', () => {
  const trip = { packingList: [{ id: 'p1', name: 'Socks', packed: false }, { id: 'p2', name: 'Hat', packed: true, packedBy: 'ben' }] }

  it('records who packed an item and clears it when unpacked', () => {
    expect(run(packingCases, trip, 'TOGGLE_PACKING_ITEM', { itemId: 'p1', userId: 'ann' }).packingList[0])
      .toMatchObject({ packed: true, packedBy: 'ann' })
    expect(run(packingCases, trip, 'TOGGLE_PACKING_ITEM', { itemId: 'p2', userId: 'ann' }).packingList[1])
      .toMatchObject({ packed: false, packedBy: null })
  })

  it('adds, updates, deletes and resets', () => {
    expect(run(packingCases, trip, 'ADD_PACKING_ITEM', { name: 'Map' }).packingList[2]).toMatchObject({ name: 'Map', packed: false })
    expect(run(packingCases, trip, 'UPDATE_PACKING_ITEM', { id: 'p1', updates: { qty: 3 } }).packingList[0]).toMatchObject({ name: 'Socks', qty: 3 })
    expect(run(packingCases, trip, 'DELETE_PACKING_ITEM', 'p1').packingList.map(p => p.id)).toEqual(['p2'])
    expect(run(packingCases, trip, 'RESET_PACKING').packingList.some(p => p.packed)).toBe(false)
  })
})

describe('to-dos', () => {
  it('cycles not started → in progress → done → not started', () => {
    let trip = { todos: [{ id: 'x', status: 'not_started', done: false }] }
    const seen = [1, 2, 3].map(() => {
      trip = run(todoCases, trip, 'TOGGLE_TODO', 'x')
      return [trip.todos[0].status, trip.todos[0].done]
    })
    expect(seen).toEqual([['in_progress', false], ['done', true], ['not_started', false]])
  })

  it('ignores an empty comment', () => {
    const trip = { todos: [{ id: 'x' }] }
    expect(run(todoCases, trip, 'ADD_TODO_COMMENT', { todoId: 'x', text: '  ' }).todos[0].comments).toBeUndefined()
    expect(run(todoCases, trip, 'ADD_TODO_COMMENT', { todoId: 'x', text: ' hi ' }).todos[0].comments[0].text).toBe('hi')
  })
})

describe('voting', () => {
  const idea = (id) => ({ id, title: id, type: 'food', status: 'pending', votes: { ann: 'up' }, createdAt: '2026-01-01' })
  const trip = { ideas: [idea('i1'), idea('i2'), idea('i3')], polls: [] }

  it('switches a vote, and removes it when repeated', () => {
    const vote = (voteType) => run(votingCases, trip, 'VOTE_IDEA', { ideaId: 'i1', userId: 'ann', voteType }).ideas[0].votes
    expect(vote('down')).toEqual({ ann: 'down' })
    expect(vote('up')).toEqual({})
  })

  it('accepts a vote on an idea that has no votes yet', () => {
    const next = run(votingCases, { ideas: [{ id: 'i1' }] }, 'VOTE_IDEA', { ideaId: 'i1', userId: 'ann', voteType: 'up' })
    expect(next.ideas[0].votes).toEqual({ ann: 'up' })
  })

  it('moves ideas into a poll and returns them intact when it is cancelled', () => {
    const options = [trip.ideas[0], trip.ideas[1]]
    const polled = run(votingCases, trip, 'CREATE_POLL', { title: 'Dinner', options, removeIdeas: true })
    expect(polled.ideas.map(i => i.id)).toEqual(['i3'])
    const cancelled = run(votingCases, polled, 'CANCEL_POLL', polled.polls[0].id)
    expect(cancelled.polls).toEqual([])
    expect(cancelled.ideas).toEqual([idea('i3'), idea('i1'), idea('i2')])
  })

  it('does not duplicate ideas that stayed in the pool', () => {
    const polled = run(votingCases, trip, 'CREATE_POLL', { options: trip.ideas.slice(0, 2) })
    expect(run(votingCases, polled, 'CANCEL_POLL', polled.polls[0].id).ideas).toHaveLength(3)
  })

  it('counts tokens, never below zero, and toggles a veto', () => {
    let state = { polls: [{ id: 'p', status: 'active', options: [], votes: {} }] }
    const vote = (extra) => { state = run(votingCases, state, 'VOTE_POLL', { pollId: 'p', userId: 'ann', optionId: 'o', ...extra }) }
    vote({ type: 'token', action: 'add' })
    vote({ type: 'token', action: 'remove' })
    vote({ type: 'token', action: 'remove' })
    vote({ type: 'veto' })
    expect(state.polls[0].votes.ann).toEqual({ tokens: { o: 0 }, veto: 'o' })
    vote({ type: 'veto' })
    expect(state.polls[0].votes.ann.veto).toBeNull()
  })
})

describe('cities', () => {
  const city = (id, name) => ({ id, city: name })
  const trip = {
    cities: [city('1', 'Tokyo'), city('2', 'Osaka'), city('3', 'Kyoto')],
    destinations: [{ city: 'Tokyo' }, { city: 'Osaka' }, { city: 'Kyoto' }],
  }

  it('keeps destinations in step when adding, renaming and reordering', () => {
    expect(run(citiesCases, trip, 'ADD_CITY', { city: 'Nara' }).destinations.at(-1).city).toBe('Nara')
    expect(run(citiesCases, trip, 'UPDATE_CITY', { id: '2', updates: { city: 'Kobe' } }).destinations[1].city).toBe('Kobe')
    const moved = run(citiesCases, trip, 'REORDER_CITIES', { fromIndex: 2, toIndex: 0 })
    expect(moved.destinations.map(d => d.city)).toEqual(['Kyoto', 'Tokyo', 'Osaka'])
  })

  it('removes the destination with the city, unless the city is visited twice', () => {
    expect(run(citiesCases, trip, 'DELETE_CITY', '1').destinations.map(d => d.city)).toEqual(['Osaka', 'Kyoto'])
    const twice = { cities: [...trip.cities, city('4', 'Tokyo')], destinations: trip.destinations }
    expect(run(citiesCases, twice, 'DELETE_CITY', '4').destinations.map(d => d.city)).toContain('Tokyo')
  })
})
