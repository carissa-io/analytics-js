import { afterEach, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { Analytics, clean, screenBucket, privacySignal, COLLECT_PATH } from '../src/core.js'
import { createAnalytics } from '../src/index.js'

let calls
const realFetch = globalThis.fetch
const setNavigator = (value) => Object.defineProperty(globalThis, 'navigator', { value, configurable: true })

beforeEach(() => {
    calls = []
    setNavigator({}) // a neutral browser: the real one (Node 21+) has a language
    globalThis.fetch = async (url, init) => { calls.push({ url, ...init, json: JSON.parse(init.body) }); return { ok: true } }
})
afterEach(() => { globalThis.fetch = realFetch })

test('sends a batch to the collect endpoint with the property in the body, no credentials, as text/plain', async () => {
    const a = createAnalytics({ property: 'cp_abc', host: 'https://api.test/' })
    a.track('signup', { plan: 'pro' })
    a.pageView('/pricing')
    await a.flush()
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://api.test' + COLLECT_PATH)
    assert.equal(calls[0].credentials, 'omit')
    assert.match(calls[0].headers['Content-Type'], /^text\/plain/)
    assert.equal(calls[0].json.property, 'cp_abc')
    assert.deepEqual(calls[0].json.events, [{ key: 'signup', plan: 'pro' }, { key: 'page_view', path: '/pricing' }])
    a.destroy()
})

test('sends nothing without a property, when disabled or on Do Not Track', async () => {
    const none = new Analytics({})
    none.track('x')
    const off = new Analytics({ property: 'cp_abc', enabled: false })
    off.track('x')
    await Promise.all([none.flush(), off.flush()])
    assert.equal(calls.length, 0)
    setNavigator({ doNotTrack: '1' })
    const dnt = new Analytics({ property: 'cp_abc' })
    dnt.track('x')
    await dnt.flush()
    assert.equal(calls.length, 0)
})

test('invalid keys are ignored and fields are cleaned', () => {
    const a = new Analytics({ property: 'cp_abc' })
    a.track('bad key!')
    a.track('ok', { good: 1, 'bad name': 2, nested: { a: 1 }, nan: NaN, user_id: 'u1', visitor: 'v', long: 'x'.repeat(400), nothing: null, no: undefined })
    const [event] = a.queue
    assert.equal(a.queue.length, 1)
    assert.deepEqual(Object.keys(event).sort(), ['good', 'key', 'long', 'nothing'])
    assert.equal(event.long.length, 255)
    a.destroy()
})

test('a full batch is sent at once and larger ones are split at 20', async () => {
    const a = new Analytics({ property: 'cp_abc' })
    for (let i = 0; i < 45; i++) a.track('e')
    await a.flush()
    assert.deepEqual(calls.map((c) => c.json.events.length).sort((x, y) => x - y), [5, 20, 20])
    a.destroy()
})

test('never throws: a failing fetch drops the events', async () => {
    globalThis.fetch = async () => { throw new Error('offline') }
    const a = new Analytics({ property: 'cp_abc' })
    a.track('e')
    await a.flush()
    assert.equal(a.queue.length, 0)
    a.destroy()
})

test('helpers', () => {
    assert.equal(screenBucket(500), 'mobile')
    assert.equal(screenBucket(800), 'tablet')
    assert.equal(screenBucket(1400), 'desktop')
    assert.equal(screenBucket(0), undefined)
    assert.equal(privacySignal({ globalPrivacyControl: true }), true)
    assert.equal(privacySignal({}), false)
    assert.deepEqual(clean({ a: true }), { a: true })
})
