import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'

// The snippet reads `window` and `document.currentScript` when it loads: fake a page, then import it fresh each time.
let calls
let n = 0
const load = async ({ attrs = {}, stub = undefined, path = '/start' } = {}) => {
    const listeners = {}
    const history = { pushState() {}, replaceState() {} }
    const win = { location: { pathname: path }, history, addEventListener: (t, fn) => { listeners[t] = fn }, carissa: stub }
    globalThis.window = win
    globalThis.location = win.location
    globalThis.document = { currentScript: { getAttribute: (k) => attrs[k] ?? null }, addEventListener() {}, documentElement: { lang: 'en' }, referrer: '' }
    await import(`../src/snippet.js?${++n}`)
    return { win, listeners }
}

beforeEach(() => {
    calls = []
    globalThis.fetch = async (url, init) => { calls.push(JSON.parse(init.body)); return { ok: true } }
})

test('data-property configures the tracker and sends the first page view', async () => {
    const { win } = await load({ attrs: { 'data-property': 'cp_abc', 'data-host': 'https://api.test' } })
    win.carissa('event', 'signup', { plan: 'pro' })
    await new Promise((r) => setTimeout(r, 1100))
    assert.equal(calls.length, 1)
    assert.equal(calls[0].property, 'cp_abc')
    assert.deepEqual(calls[0].events.map((e) => e.key), ['page_view', 'signup'])
    assert.equal(calls[0].events[0].path, '/start')
    win.carissa('disable')
})

test('calls queued by the stub before the script loaded are replayed (gtag style)', async () => {
    const stub = function () { (stub.q = stub.q || []).push(arguments) }
    stub('config', 'cp_abc', { send_page_view: false })
    stub('event', 'early', { a: 1 })
    const { win } = await load({ stub })
    await new Promise((r) => setTimeout(r, 1100))
    assert.deepEqual(calls[0].events.map((e) => e.key), ['early'])
    win.carissa('disable')
})

test('a route change in a single-page app is a page view', async () => {
    const { win } = await load({ attrs: { 'data-property': 'cp_abc', 'data-page-view': 'false' } })
    win.location.pathname = '/next'
    win.history.pushState({}, '', '/next')
    await new Promise((r) => setTimeout(r, 1100))
    assert.deepEqual(calls[0].events, [{ key: 'page_view', path: '/next', lang: 'en' }])
    win.carissa('disable')
})
