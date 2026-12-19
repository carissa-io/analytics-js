/**
 * The shared core: a queue of events sent in batches to Carissa's browser endpoint.
 *
 * Privacy, by construction: no cookies, no localStorage / sessionStorage / IndexedDB, no fingerprinting. The queue lives
 * in memory. Nothing is sent when the browser says Do Not Track or Global Privacy Control. It never throws into the page.
 */

export const DEFAULT_HOST = 'https://api.carissa.io'
export const COLLECT_PATH = '/api/v1/public/analytics/collect'
export const BATCH_MAX = 20 // the API's limit per request from a browser
export const FIELDS_MAX = 48
const VALUE_MAX = 255
const KEY = /^[A-Za-z0-9_.:-]{1,100}$/
const FIELD = /^[A-Za-z0-9_.-]{1,64}$/
const RESERVED = new Set(['key', 'user_id', 'app', 'visitor', 'property'])

/** mobile < 768 px <= tablet < 1024 px <= desktop: a coarse bucket, never the exact size. */
export function screenBucket(width) {
    if (!Number.isFinite(width) || width <= 0) return undefined
    return width < 768 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop'
}

/** True when the browser asks not to be tracked (Do Not Track or Global Privacy Control). */
export function privacySignal(nav = globalThis.navigator) {
    try {
        return nav?.doNotTrack === '1' || nav?.globalPrivacyControl === true
    } catch {
        return false
    }
}

/** Keeps what the API accepts: valid names, scalar values, strings cut to 255 characters, at most 48 fields. */
export function clean(fields) {
    const out = {}
    let count = 0
    for (const [name, value] of Object.entries(fields ?? {})) {
        if (count >= FIELDS_MAX) break
        if (!FIELD.test(name) || RESERVED.has(name) || value === undefined) continue
        let v = value
        if (typeof v === 'string') v = v.slice(0, VALUE_MAX)
        else if (typeof v === 'number') { if (!Number.isFinite(v)) continue }
        else if (typeof v !== 'boolean' && v !== null) continue
        out[name] = v
        count++
    }
    return out
}

export class Analytics {
    #property
    #url
    #enabled
    #delay
    #queue = []
    #timer = null
    #onHide = null

    /**
     * @param {object} options
     * @param {string} options.property  The analytics property's public id (`cp_...`), safe to publish in a page.
     * @param {string} [options.host='https://api.carissa.io']
     * @param {boolean} [options.enabled=true]  false sends nothing (development, tests, an opt-out).
     * @param {number} [options.flushDelay=1000]  ms to wait for more events before sending a batch.
     */
    constructor({ property, host = DEFAULT_HOST, enabled = true, flushDelay = 1000 } = {}) {
        this.#property = typeof property === 'string' && property !== '' ? property : null
        this.#url = String(host ?? DEFAULT_HOST).replace(/\/$/, '') + COLLECT_PATH
        this.#enabled = enabled !== false
        this.#delay = flushDelay
        if (this.#enabled) this.#listen()
    }

    /** Whether events are being sent: enabled, with a property, and no Do Not Track / Global Privacy Control. */
    get active() {
        return this.#enabled && this.#property !== null && !privacySignal()
    }

    /** What is waiting to be sent (a copy). */
    get queue() { return this.#queue.map((e) => ({ ...e })) }

    setEnabled(enabled) {
        this.#enabled = enabled !== false
        if (!this.#enabled) this.#drop()
        else this.#listen()
    }

    /** Queues `{ key, ...fields }` with the page's path, referrer, lang and screen size bucket. */
    track(key, fields = {}) {
        try {
            if (!this.active || typeof key !== 'string' || !KEY.test(key)) return
            this.#queue.push({ key, ...clean({ ...this.#page(), ...fields }) })
            if (this.#queue.length >= BATCH_MAX) this.flush()
            else this.#schedule()
        } catch { /* never into the page */ }
    }

    /** A `page_view`; `path` defaults to location.pathname (pass a route like /users/:id to group pages). */
    pageView(path, fields = {}) {
        this.track('page_view', path ? { ...fields, path } : fields)
    }

    /** Sends what is queued now with fetch (keepalive, no credentials). Resolves when done; never rejects. */
    flush() {
        this.#clearTimer()
        const sends = []
        while (this.#queue.length) sends.push(this.#send(this.#queue.splice(0, BATCH_MAX)))
        return Promise.all(sends).then(() => undefined)
    }

    /** Sends what is queued with navigator.sendBeacon (the page is going away); falls back to fetch. */
    flushBeacon() {
        try {
            this.#clearTimer()
            const nav = globalThis.navigator
            if (typeof nav?.sendBeacon !== 'function' || typeof Blob === 'undefined') return this.flush()
            while (this.#queue.length) {
                const batch = this.#queue.splice(0, BATCH_MAX)
                if (!nav.sendBeacon(this.#url, new Blob([this.#body(batch)], { type: 'text/plain' }))) this.#send(batch)
            }
        } catch { /* dropped */ }
        return Promise.resolve()
    }

    /** Stops listening to the page and drops what is queued. */
    destroy() {
        this.#drop()
        if (this.#onHide) {
            try {
                globalThis.document?.removeEventListener?.('visibilitychange', this.#onHide)
                globalThis.removeEventListener?.('pagehide', this.#onHide)
            } catch { /* nothing to undo */ }
            this.#onHide = null
        }
    }

    #body(events) {
        return JSON.stringify({ property: this.#property, events })
    }

    #drop() {
        this.#clearTimer()
        this.#queue = []
    }

    #page() {
        const loc = globalThis.location
        const doc = globalThis.document
        const nav = globalThis.navigator
        return {
            path: loc?.pathname || undefined,
            referrer: doc?.referrer || undefined,
            lang: doc?.documentElement?.lang || nav?.language || undefined,
            screen: screenBucket(globalThis.screen?.width ?? globalThis.innerWidth),
        }
    }

    #schedule() {
        if (this.#timer !== null) return
        this.#timer = setTimeout(() => { this.#timer = null; this.flush() }, this.#delay)
    }

    #clearTimer() {
        if (this.#timer !== null) clearTimeout(this.#timer)
        this.#timer = null
    }

    #listen() {
        if (this.#onHide) return
        const doc = globalThis.document
        if (typeof doc?.addEventListener !== 'function') return
        this.#onHide = (event) => {
            if (event?.type === 'pagehide' || doc.visibilityState === 'hidden') this.flushBeacon()
        }
        doc.addEventListener('visibilitychange', this.#onHide)
        globalThis.addEventListener?.('pagehide', this.#onHide)
    }

    async #send(events) {
        try {
            if (!events.length || typeof fetch !== 'function') return
            await fetch(this.#url, {
                method: 'POST',
                // text/plain keeps it a "simple" request: no CORS preflight.
                headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                body: this.#body(events),
                keepalive: true,
                credentials: 'omit',
            })
            // 4xx (origin not allowed, invalid, throttled, out of events) and 5xx: dropped, never retried.
        } catch { /* network error: dropped */ }
    }
}
