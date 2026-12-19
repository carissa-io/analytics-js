export type Scalar = string | number | boolean | null
export type Fields = Record<string, Scalar | undefined>

export interface AnalyticsOptions {
    /** The analytics property's public id (`cp_...`). */
    property: string
    /** Default `https://api.carissa.io`. */
    host?: string
    /** `false` sends nothing (development, tests, an opt-out). Default `true`. */
    enabled?: boolean
    /** Milliseconds to wait for more events before sending a batch. Default 1000. */
    flushDelay?: number
}

export class Analytics {
    constructor(options: AnalyticsOptions)
    readonly active: boolean
    readonly queue: Array<Record<string, Scalar>>
    setEnabled(enabled: boolean): void
    track(key: string, fields?: Fields): void
    pageView(path?: string, fields?: Fields): void
    flush(): Promise<void>
    flushBeacon(): Promise<void>
    destroy(): void
}

export function createAnalytics(options: AnalyticsOptions): Analytics
export default createAnalytics
export const DEFAULT_HOST: string
export const COLLECT_PATH: string
export const BATCH_MAX: number
export function screenBucket(width: number): 'mobile' | 'tablet' | 'desktop' | undefined
export function privacySignal(nav?: Navigator): boolean
