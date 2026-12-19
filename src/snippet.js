import { Analytics, DEFAULT_HOST } from './core.js'

/**
 * The gtag-style version: add the script, then call the global `carissa()` function.
 *
 *   <script async src="https://cdn.jsdelivr.net/npm/@carissa-io/analytics" data-property="cp_xxxxxxxxxxxxxxxx"></script>
 *
 *   carissa('event', 'signup', { plan: 'pro' })
 *   carissa('page_view', '/checkout/:step')
 *
 * Calls made before the script has loaded are queued by this stub (put it before the script, like gtag):
 *
 *   window.carissa = window.carissa || function () { (window.carissa.q = window.carissa.q || []).push(arguments) }
 *   carissa('config', 'cp_xxxxxxxxxxxxxxxx')
 *
 * Commands: config <property> [{ host, send_page_view, track_history, enabled }] | event <name> [fields] |
 *           page_view [path] [fields] | disable | enable.
 * `data-property` on the script tag is the same as `config` (and sends the first page view).
 */
const win = globalThis.window ?? globalThis
let analytics = null
let trackHistory = true
let patched = false

function configure(property, options = {}) {
    if (analytics) analytics.destroy()
    analytics = new Analytics({ property, host: options.host ?? DEFAULT_HOST, enabled: options.enabled !== false })
    trackHistory = options.track_history !== false
    if (trackHistory) watchHistory()
    if (options.send_page_view !== false) analytics.pageView()
}

/** A single-page app changes the URL without loading a page: count each route change as a page view. */
function watchHistory() {
    if (patched || !win.history || typeof win.addEventListener !== 'function') return
    patched = true
    let last = win.location?.pathname
    const changed = () => {
        const now = win.location?.pathname
        if (now === last) return
        last = now
        if (trackHistory) analytics?.pageView()
    }
    for (const method of ['pushState', 'replaceState']) {
        const original = win.history[method]
        win.history[method] = function (...args) {
            const result = original.apply(this, args)
            changed()
            return result
        }
    }
    win.addEventListener('popstate', changed)
}

export function command(name, ...args) {
    try {
        switch (name) {
            case 'config': return configure(args[0], args[1])
            case 'event': return analytics?.track(args[0], args[1])
            case 'page_view': {
                const [first, second] = args
                return typeof first === 'string' ? analytics?.pageView(first, second) : analytics?.pageView(undefined, first)
            }
            case 'disable': return analytics?.setEnabled(false)
            case 'enable': return analytics?.setEnabled(true)
        }
    } catch { /* never into the page */ }
}

function boot() {
    const script = globalThis.document?.currentScript
    const stub = win.carissa
    const queued = stub && Array.isArray(stub.q) ? stub.q : []
    win.carissa = (...args) => command(...args)
    const property = script?.getAttribute?.('data-property')
    if (property) {
        configure(property, {
            host: script.getAttribute('data-host') || undefined,
            send_page_view: script.getAttribute('data-page-view') !== 'false',
            track_history: script.getAttribute('data-history') !== 'false',
        })
    }
    for (const call of queued) command(...Array.from(call))
}

boot()
