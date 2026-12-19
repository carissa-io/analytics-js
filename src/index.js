import { Analytics } from './core.js'

export { Analytics, DEFAULT_HOST, COLLECT_PATH, BATCH_MAX, screenBucket, privacySignal } from './core.js'

/**
 * The ES-module version (it sends with fetch):
 *
 *   import { createAnalytics } from '@carissa-io/analytics'
 *   const carissa = createAnalytics({ property: 'cp_xxxxxxxxxxxxxxxx' })
 *   carissa.pageView()
 *   carissa.track('signup', { plan: 'pro' })
 */
export function createAnalytics(options) {
    return new Analytics(options)
}

export default createAnalytics
