import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createTripSync } from './tripSync'
import { createOutbox } from './outbox'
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
    publish,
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

function createStorage() {
  const map = new Map()
  return {
    get length() { return map.size },
    key: (i) => [...map.keys()][i],
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  }
}

function createClient(server, userId, { lag = 100, online = () => true, storage = createStorage() } = {}) {
  const client = { storage, state: { trips: {}, documentsByTrip: {}, syncBase: {}, activeTripId: 't1' }, lag, errors: [] }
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
      outbox: createOutbox(userId, storage),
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
const SEEDS = Array.from({ length: 20 }, (_, i) => i + 1)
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

  it('queues only the fields that changed when the device cannot store the edit', async () => {
    const queue = vi.fn(async () => {})
    const full = { ...createStorage(), setItem() { throw new Error('QuotaExceededError') } }
    const offline = createClient({ ...server, listen: server.listen, transact: null, write: queue }, 'ann', { online: () => false, storage: full })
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

  describe('offline', () => {
    // A phone whose connection and app can be switched off
    function createPhone(storage = createStorage()) {
      const phone = { online: true, storage }
      let cache = null // Firestore's offline copy of the trip
      phone.open = () => {
        let running = true
        const never = new Promise(() => {}) // code of a closed page doesn't continue
        phone.close = () => { running = false; phone.app.sync.stop() }
        phone.app = createClient({
          listen: (fn, lag) => {
            const receive = (s) => {
              if (!running) return
              if (phone.online) cache = structuredClone(s)
              else if (fn.started) return
              fn.started = true
              fn(structuredClone(cache))
            }
            server.listen(receive, lag)
          },
          transact: async (...args) => {
            if (!phone.online) throw Object.assign(new Error('offline'), { code: 'unavailable' })
            try {
              await server.transact(...args)
            } finally {
              if (!running) await never
            }
          },
          write: () => { throw new Error('must not write past the merge') },
        }, 'ann', { storage: phone.storage, online: () => phone.online })
      }
      phone.goOnline = () => {
        phone.online = true
        server.publish() // Firestore sends what was missed
        phone.app.sync.flush()
      }
      phone.reconnect = async () => { phone.goOnline(); await settle() }
      phone.open()
      return phone
    }
    let phone
    beforeEach(() => { ann.sync.stop(); phone = createPhone() })
    afterEach(() => phone.close())
    const serverTodos = () => server.trip.todos.map(t => t.id).sort()

    it('merges offline edits with what others changed meanwhile', async () => {
      phone.online = false
      phone.app.dispatch('ADD_TODO', { id: 'ann1' })
      await settle()
      ben.dispatch('ADD_TODO', { id: 'ben1' })
      ben.dispatch('DELETE_TODO', 'visa')
      await settle()
      expect(serverTodos()).toEqual(['ben1'])
      await phone.reconnect()
      expect(serverTodos()).toEqual(['ann1', 'ben1'])
      expect(phone.app.todos()).toEqual(['ann1', 'ben1'])
      expect(phone.storage.length).toBe(0)
    })

    it('keeps offline edits when the app is closed before reconnecting', async () => {
      phone.online = false
      phone.app.dispatch('ADD_TODO', { id: 'ann1' })
      await vi.advanceTimersByTimeAsync(1100)
      phone.close()
      ben.dispatch('ADD_TODO', { id: 'ben1' })
      await settle()
      phone.online = true
      phone.open()
      expect(phone.app.todos()).toEqual(['ann1', 'ben1', 'visa'])
      await settle()
      expect(serverTodos()).toEqual(['ann1', 'ben1', 'visa'])
      expect(phone.storage.length).toBe(0)
    })

    it('does not bring back an offline edit that was undone', async () => {
      phone.online = false
      phone.app.dispatch('ADD_TODO', { id: 'oops' })
      await vi.advanceTimersByTimeAsync(1100)
      phone.app.dispatch('DELETE_TODO', 'oops')
      await vi.advanceTimersByTimeAsync(1100)
      phone.close()
      phone.online = true
      phone.open()
      await settle()
      expect(phone.app.todos()).toEqual(['visa'])
      expect(server.writes).toBe(0)
    })

    it('does not apply a save twice when the reply was lost', async () => {
      const transact = server.transact
      server.transact = async function (...args) {
        await transact.apply(this, args)
        phone.online = false
        throw Object.assign(new Error('lost reply'), { code: 'unavailable' })
      }
      phone.app.dispatch('ADD_TODO', { id: 'ann1' })
      await vi.advanceTimersByTimeAsync(1100)
      phone.close()
      server.transact = transact
      await settle()
      ben.dispatch('DELETE_TODO', 'ann1') // must stay deleted
      await settle()
      phone.online = true
      phone.open()
      await settle()
      expect(serverTodos()).toEqual(['visa'])
      expect(phone.app.todos()).toEqual(['visa'])
      expect(phone.storage.length).toBe(0)
    })

    it('does not lose edits made in two tabs that are closed offline', async () => {
      const second = createPhone(phone.storage)
      phone.online = second.online = false
      phone.app.dispatch('ADD_TODO', { id: 'tab1' })
      second.app.dispatch('ADD_TODO', { id: 'tab2' })
      await vi.advanceTimersByTimeAsync(1100)
      phone.close()
      second.close()
      phone.online = true
      phone.open()
      await settle()
      expect(serverTodos()).toEqual(['tab1', 'tab2', 'visa'])
      expect(phone.storage.length).toBe(0)
    })

    it('sends the undo of a save whose reply was lost', async () => {
      const transact = server.transact
      server.transact = async function (...args) {
        server.transact = transact
        await transact.apply(this, args)
        phone.online = false
        throw Object.assign(new Error('lost reply'), { code: 'unavailable' })
      }
      phone.app.dispatch('ADD_TODO', { id: 'oops' })
      await vi.advanceTimersByTimeAsync(1100)
      phone.app.dispatch('DELETE_TODO', 'oops')
      await settle()
      expect(serverTodos()).toEqual(['oops', 'visa'])
      await phone.reconnect()
      expect(serverTodos()).toEqual(['visa'])
      expect(phone.app.todos()).toEqual(['visa'])
    })

    it('does not bring back an undone edit after a save that failed', async () => {
      const transact = server.transact
      server.transact = async () => { throw Object.assign(new Error('weak signal'), { code: 'unavailable' }) }
      phone.app.dispatch('ADD_TODO', { id: 'oops' })
      await vi.advanceTimersByTimeAsync(1100)
      phone.app.dispatch('DELETE_TODO', 'oops')
      await vi.advanceTimersByTimeAsync(1100)
      phone.close()
      server.transact = transact
      phone.open()
      await settle()
      expect(phone.app.todos()).toEqual(['visa'])
      expect(serverTodos()).toEqual(['visa'])
    })

    it('keeps an edit made while a save is running when the app is closed', async () => {
      phone.app.dispatch('ADD_TODO', { id: 'ann1' })
      await vi.advanceTimersByTimeAsync(1010) // the save has started, not finished
      phone.app.dispatch('ADD_TODO', { id: 'ann2' })
      phone.app.sync.flush()
      phone.close()
      phone.open()
      await settle()
      expect(serverTodos()).toEqual(['ann1', 'ann2', 'visa'])
      expect(phone.storage.length).toBe(0)
    })

    it('drops an edit the server refuses, instead of retrying it on every visit', async () => {
      const transact = server.transact
      server.transact = async () => { throw Object.assign(new Error('no'), { code: 'invalid-argument' }) }
      phone.app.dispatch('ADD_TODO', { id: 'bad' })
      await settle()
      phone.close()
      server.transact = transact
      phone.open()
      await settle()
      expect(phone.app.todos()).toEqual(['visa'])
    })

    it.each(SEEDS)('converges when the connection drops at random (%i)', async (seed) => {
      const rand = (n) => (seed = (seed * 48271) % 2147483647) % n
      const alive = new Set(['visa'])
      const own = (ids) => [...ids].filter(id => id.startsWith('ann')).sort()
      const expectOwnEditsOnScreen = () => expect(own(phone.app.todos())).toEqual(own(alive))
      for (let i = 0; i < 300; i++) {
        const who = rand(2) ? phone.app : ben
        const name = who === ben ? 'ben' : 'ann'
        const mine = who.todos().filter(id => id.startsWith(name))
        if (mine.length && rand(3) === 0) {
          const id = mine[rand(mine.length)]
          who.dispatch('DELETE_TODO', id)
          alive.delete(id)
        } else {
          who.dispatch('ADD_TODO', { id: `${name}${i}` })
          alive.add(`${name}${i}`)
        }
        await vi.advanceTimersByTimeAsync(rand(1600))
        expectOwnEditsOnScreen()
        if (rand(6) === 0) {
          if (phone.online) phone.online = false
          else phone.goOnline()
        }
        if (rand(15) === 0) {
          phone.app.sync.flush() // what hiding the app does
          await vi.advanceTimersByTimeAsync(0)
          phone.close()
          phone.open()
          expectOwnEditsOnScreen()
        }
      }
      await phone.reconnect()
      expect(serverTodos()).toEqual([...alive].sort())
      expect(phone.app.todos()).toEqual([...alive].sort())
      expect(ben.todos()).toEqual([...alive].sort())
    })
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
