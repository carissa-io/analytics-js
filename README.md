# @carissa-io/analytics

Cookie-less analytics for [Carissa](https://carissa.io) in a web page. No cookies, no storage, no dependencies, so no cookie banner.
Two ways to use it, the same events either way:

- a **gtag-style script**: `carissa('event', 'signup', { plan: 'pro' })` (about 2.4 KB gzipped)
- an **ES module** (sends with `fetch`): `createAnalytics({ property })`

Server-side (PHP, Python)? See `carissa-io/analytics` on Packagist and `carissa-io-analytics` on PyPI. They use your secret credentials; this package never does.

You need a **property** in Carissa (dashboard → your organization → Analytics → Properties): it gives a public id like `cp_xxxxxxxxxxxxxxxx` (safe to put in a page) and lets you list the **allowed origins** (your site's `https://…`). Events from any other origin are refused.

## Script (like gtag.js)

```html
<script async src="https://cdn.jsdelivr.net/npm/@carissa-io/analytics" data-property="cp_xxxxxxxxxxxxxxxx"></script>
```

That alone sends a `page_view` on load and on every route change of a single-page app. Then, anywhere:

```js
carissa('event', 'signup', { plan: 'pro' })      // an event with fields (strings, numbers, booleans; nothing personal)
carissa('page_view', '/checkout/:step')          // a page view with a custom path
```

Like gtag, you can also call it before the script has loaded:

```html
<script>
  window.carissa = window.carissa || function () { (window.carissa.q = window.carissa.q || []).push(arguments) }
  carissa('config', 'cp_xxxxxxxxxxxxxxxx', { send_page_view: true })
  carissa('event', 'cta_click', { where: 'hero' })
</script>
<script async src="https://cdn.jsdelivr.net/npm/@carissa-io/analytics"></script>
```

| Command | What it does |
|---|---|
| `carissa('config', property, options?)` | Starts tracking. Options: `host` (default `https://api.carissa.io`), `send_page_view` (default true), `track_history` (route changes, default true), `enabled` |
| `carissa('event', name, fields?)` | An event |
| `carissa('page_view', path?, fields?)` | A page view; `path` defaults to the current one |
| `carissa('disable')` / `carissa('enable')` | An opt-out switch (for your cookie-less consent UI, if you have one) |

Script tag attributes: `data-property`, `data-host`, `data-page-view="false"`, `data-history="false"`.
Pin a version in production: `https://cdn.jsdelivr.net/npm/@carissa-io/analytics@0.1/dist/carissa.min.js`.

## ES module (fetch)

```bash
npm install @carissa-io/analytics
```

```js
import { createAnalytics } from '@carissa-io/analytics'

const carissa = createAnalytics({ property: 'cp_xxxxxxxxxxxxxxxx', enabled: import.meta.env.PROD })
carissa.pageView()                        // path = location.pathname
carissa.pageView('/users/:id')            // group pages by route, not by id
carissa.track('signup', { plan: 'pro' })
```

Events are queued and sent in batches (up to 20, after 1 s, or when the page is hidden, using `sendBeacon`). `await carissa.flush()` sends right away. `createAnalytics` options: `property`, `host`, `enabled`, `flushDelay`. TypeScript types are included.

## What is sent, and what is not

Each event is `{ key, path, referrer, lang, screen, …your fields }` to `POST {host}/api/v1/public/analytics/collect`. Carissa adds a daily hash of IP + user agent as `visitor` (unique visitors per day, impossible to follow across days), removes the query string from `path` and keeps only the host of `referrer`. `screen` is `mobile`, `tablet` or `desktop`, never the exact size.

- No cookies, no `localStorage` / `sessionStorage` / IndexedDB, no fingerprinting.
- Nothing is sent when the browser sends **Do Not Track** or **Global Privacy Control**.
- It never throws into your page; a failed request drops the events.
- Field names `A-Za-z0-9_.-` (max 64), at most 48 fields, scalar values, strings cut at 255 characters. `user_id`, `visitor`, `app` and `property` are reserved and ignored.
- Each event spends one event of your Carissa balance (the free monthly events go first).

## Develop

```bash
npm install
npm test          # node:test
npm run build     # dist/index.js (ESM), dist/carissa.min.js (IIFE), dist/index.d.ts
```

Releases: push a tag `vX.Y.Z` (see `.github/workflows/publish.yml`; npm trusted publishing with provenance).

MIT.
