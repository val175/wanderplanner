import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createTripSync } from './tripSync'
import { tripReducer } from '../state/tripReducer'

vi.mock('../utils/tripStatus', () => ({ getEffectiveStatus: () => 'upcoming' }))

/** In-memory Firestore stand-in: optimistic transactions, delayed snapshots. */
function createServer(trip) {
  let doc = structuredClone(trip)
  let version = 1
  const listeners = []
  const publish = () => {
    const snapshot = { t1: { trip: structuredClone(doc), version } }
    listeners.forEach(({ fn, lag }) => setTimeout(() => fn(snapshot), lag()))
  }
  return {
    get trip() { return doc },
    writes: 0,
    listen(fn, lag) { listeners.push({ fn, lag }); fn({ t1: { trip: structuredClone(doc), version } }) },
    write(fields) { doc = { ...doc, ...structuredClone(fields) }; version++; this.writes++; publish() },
    async transact(_id, fn) {
      for (;;) {
        const readVersion = version
        const fields = fn(structuredClone(doc), readVersion)
        await new Promise(r => setTimeout(r, 50))
        if (version !== readVersion) continue
        if (fields) this.write(fields)
        await new Promise(r => setTimeout(r, 20))
        return
      }
    },
  }
}

function createClient(server, userId, { lag = 100, online = () => true } = {}) {
  const client = { state: { trips: {}, documentsByTrip: {}, syncBase: {}, activeTripId: 't1' }, lag, errors: [] }
  const dispatch = (type, payload) => {
    client.state = tripReducer(client.state, { type, payload })
    client.sync.localChanged()
  }
  client.sync = createTripSync({
    userId,
    getState: () => client.state,
    applyRemote: (payload) => dispatch('SET_TRIPS_FROM_FIRESTORE', payload),
    onError: (e) => client.errors.push(e),
    io: {
      isOnline: online,
      transact: (id, fn) => server.transact(id, fn),
      queue: async (_id, fields) => server.write(fields),
      create: async (_id, trip) => server.write(trip),
    },
  })
  client.dispatch = dispatch
  client.todos = () => client.state.trips.t1.todos.map(t => t.id).sort()
  server.listen((s) => client.sync.receive(s), () => client.lag)
  return client
}

const TRIP = { id: 't1', name: 'Japan', memberIds: ['ann', 'ben'], travelerIds: [], todos: [{ id: 'visa' }], budget: [], itinerary: [], documents: {} }
const settle = () => vi.advanceTimersByTimeAsync(20_000)

describe('tripSync', () => {
  let server, ann, ben
  beforeEach(() => {
    vi.useFakeTimers()
    server = createServer(TRIP)
    ann = createClient(server, 'ann')
    ben = createClient(server, 'ben')
  })
  afterEach(() => { ann.sync.stop(); ben.sync.stop(); vi.useRealTimers() })

  const expectEveryoneHas = (...ids) => {
    expect(server.trip.todos.map(t => t.id).sort()).toEqual(ids)
    expect(ann.todos()).toEqual(ids)
    expect(ben.todos()).toEqual(ids)
  }

  it('does not write anything just from loading a trip', async () => {
    await settle()
    expect(server.writes).toBe(0)
  })

  it('keeps both edits when two people save at the same moment', async () => {
    ann.dispatch('ADD_TODO', { id: 'ann1' })
    ben.dispatch('ADD_TODO', { id: 'ben1' })
    await settle()
    expectEveryoneHas('ann1', 'ben1', 'visa')
    expect(server.writes).toBe(2)
  })

  it('keeps an unsaved edit when a remote change arrives during the save delay', async () => {
    ben.dispatch('ADD_TODO', { id: 'ben1' })
    await vi.advanceTimersByTimeAsync(800)
    ann.dispatch('ADD_TODO', { id: 'ann1' })
    await vi.advanceTimersByTimeAsync(500) // Ben's save reaches Ann first
    expect(ann.todos()).toEqual(['ann1', 'ben1', 'visa'])
    await settle()
    expectEveryoneHas('ann1', 'ben1', 'visa')
  })

  it.each([10, 60, 100, 1500, 4000])('does not resurrect an item deleted before its save is confirmed (%ims lag)', async (lag) => {
    ann.lag = lag
    for (const wait of [1010, 1060, 1080, 1100]) {
      ann.dispatch('ADD_TODO', { id: `tmp${wait}` })
      await vi.advanceTimersByTimeAsync(wait)
      ann.dispatch('DELETE_TODO', `tmp${wait}`)
      ben.dispatch('ADD_TODO', { id: `ben${wait}` })
      await settle()
    }
    expectEveryoneHas('ben1010', 'ben1060', 'ben1080', 'ben1100', 'visa')
  })

  it('saves a change even if code mutated the trip object in place', async () => {
    const [todo] = ann.state.trips.t1.todos
    todo.status = 'done'
    ann.dispatch('SET_TODOS', [todo])
    await settle()
    expect(server.trip.todos[0].status).toBe('done')
    expect(ben.state.trips.t1.todos[0].status).toBe('done')
  })

  it('writes only the fields that changed when offline', async () => {
    const queue = vi.fn(async () => {})
    const offline = createClient({ ...server, listen: server.listen, transact: null, write: queue }, 'ann', { online: () => false })
    offline.dispatch('ADD_TODO', { id: 'off' })
    await vi.advanceTimersByTimeAsync(1100)
    offline.sync.stop()
    expect(Object.keys(queue.mock.calls[0][0])).toEqual(['todos'])
  })

  it('reports a failed save and keeps the edit for the next attempt', async () => {
    const transact = server.transact
    server.transact = async () => { throw Object.assign(new Error('no'), { code: 'permission-denied' }) }
    ann.dispatch('ADD_TODO', { id: 'ann1' })
    await settle()
    expect(ann.errors).toHaveLength(1)
    expect(ann.todos()).toContain('ann1')
    server.transact = transact
    ann.sync.flush()
    await settle()
    expectEveryoneHas('ann1', 'visa')
  })

  it('converges under random concurrent edits', async () => {
    let seed = 7
    const rand = (n) => (seed = (seed * 48271) % 2147483647) % n
    const alive = new Set(['visa'])
    for (let i = 0; i < 300; i++) {
      const who = rand(2) ? ann : ben
      who.lag = [10, 90, 700][rand(3)]
      const mine = who.todos().filter(id => id.startsWith(who === ann ? 'ann' : 'ben'))
      if (mine.length && rand(3) === 0) {
        const id = mine[rand(mine.length)]
        who.dispatch('DELETE_TODO', id)
        alive.delete(id)
      } else {
        const id = `${who === ann ? 'ann' : 'ben'}${i}`
        who.dispatch('ADD_TODO', { id })
        alive.add(id)
      }
      await vi.advanceTimersByTimeAsync(rand(1600))
    }
    await settle()
    expectEveryoneHas(...[...alive].sort())
  })
})
