/**
 * @file db.ts
 * @description SWR-style data layer over Firebase RTDB.
 *
 * Translation nodes resolve instantly from the build-time `database.json`
 * snapshot (bundled as per-locale lazy chunks via the virtual:i18n-boot-index
 * module), then silently revalidate against Firebase — divergent live data
 * re-renders through the caller's onUpdate callback. Non-translation paths
 * go straight to REST with a localStorage copy as offline fallback.
 */

import { DB_PATHS } from '@core/tokens/routes/paths.js'
import { CHAR_STRINGS } from '@core/tokens/strings/chars.js'
import { TYPE_STRINGS } from '@core/tokens/strings/types.js'
import bootLoaders from 'virtual:i18n-boot-index'
import { CACHE_STORAGE_KEYS } from '@core/tokens/data/storage.js'
import { CDN_URLS } from '@core/tokens/media/urls.js'
import { MEDIA_ATTRS } from '@core/tokens/attrs/media.js'

/** Minimal Firebase-style snapshot shape callers consume. */
export interface DbSnapshot {
  exists: () => boolean
  val: () => unknown
}

/** Lazy chunk loaders per locale emitted by the i18n-boot-index plugin. */
type BootLoader = Record<string, () => Promise<{ default: unknown }>>

// Resolved-read promise map — repeated reads of a node share one resolution.
const _dbCache = new Map<string, Promise<DbSnapshot>>()

// Per-path divergence subscribers — EVERY caller's onUpdate registers,
// cache-hit callers included. A remounted reader whose first mount primed
// the cache must still converge on live data; keeping one callback slot
// per path would silently drop the live mount's re-render and pin stale
// snapshot data on screen.
const _dbSubs = new Map<string, Set<(_snapshot: DbSnapshot) => void>>()

// Per-locale snapshot-chunk promises (core / projects), so each lazy chunk
// is imported at most once.
const _bootChunks = new Map<string, Promise<unknown>>()

/** Wraps a raw node value in the snapshot shape ({exists, val}) callers expect. */
const _snapshot = (data: unknown): DbSnapshot => {
  const isNull = data === null || data === undefined

  return {
    exists: () => !isNull,
    val: () => data,
  }
}

/**
 * Resolves a translations path against the build-time snapshot of
 * database.json (per-locale lazy chunks). Returns undefined when the path is
 * not covered (non-translation paths, unknown locale) so the caller falls
 * back to the network.
 */
const _fromBootstrap = async (cleanPath: string): Promise<unknown> => {
  if (!cleanPath.startsWith(DB_PATHS.TRANSLATIONS)) return undefined

  const segments = cleanPath
    .slice(DB_PATHS.TRANSLATIONS.length)
    .split(CHAR_STRINGS.SLASH)
    .filter(Boolean)

  const [locale, ...rest] = segments

  const loader = (bootLoaders as Record<string, BootLoader> | undefined)?.[locale]

  if (!loader) return undefined

  const part =
    rest[0] === DB_PATHS.PROJECTS_SEGMENT ? DB_PATHS.PROJECTS_SEGMENT : DB_PATHS.CORE_SEGMENT

  const key = `${locale}/${part}`

  if (!_bootChunks.has(key)) {
    _bootChunks.set(
      key,
      loader[part]()
        .then((m) => m.default)
        .catch(() => null)
    )
  }

  const chunk = await _bootChunks.get(key)

  if (!chunk) return undefined

  return rest.reduce<unknown>(
    (cur, seg) => (cur == null ? undefined : (cur as Record<string, unknown>)[seg]),
    chunk
  )
}

/**
 * Starts downloading one snapshot chunk for a locale right away so the first
 * render does not wait for an extra network hop after the route chunk.
 * @param locale Locale whose snapshot chunk should load.
 * @param part Snapshot partition to warm (`core` or `projects`).
 */
const warmBootstrapPart = (locale: string, part: string): void => {
  const loader = (bootLoaders as Record<string, BootLoader> | undefined)?.[locale]

  if (!loader) return

  const key = `${locale}/${part}`

  if (!_bootChunks.has(key)) {
    _bootChunks.set(
      key,
      loader[part]()
        .then((m) => m.default)
        .catch(() => null)
    )
  }
}

/**
 * Starts downloading the core snapshot chunk for a locale right away so the
 * first render does not wait for an extra network hop after the route chunk.
 * @param locale Locale whose core snapshot chunk should load.
 */
export const warmBootstrap = (locale: string): void => {
  warmBootstrapPart(locale, DB_PATHS.CORE_SEGMENT)
}

/**
 * Starts downloading the projects snapshot chunk for a locale right away.
 * Project data is part of the critical render path on project routes;
 * warming it beside the route chunk removes the serialized dynamic-import
 * hop that otherwise leaves the skeleton mounted for another network round
 * trip and reintroduces the content as a layout shift. Home paper copy
 * deliberately warms the same chunk only after window load.
 * @param locale Locale whose projects snapshot chunk should load.
 */
export const warmBootstrapProjects = (locale: string): void => {
  warmBootstrapPart(locale, DB_PATHS.PROJECTS_SEGMENT)
}

/** Reads the localStorage mirror of a node (offline fallback); null-safe. */
const _readLocalCache = (cleanPath: string): unknown => {
  try {
    if (typeof localStorage === TYPE_STRINGS.UNDEFINED) return null

    const raw = localStorage.getItem(CACHE_STORAGE_KEYS.FB_CACHE_PREFIX + cleanPath)

    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/**
 * Key-order-insensitive stringify: Firebase may return object keys in a
 * different order than the build snapshot even when content is identical.
 * Array order is preserved (it is meaningful).
 */
const _sortedStringify = (value: unknown): string =>
  JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, (v as Record<string, unknown>)[k]])
        )
      : v
  )

/** Persists a node to localStorage; swallows quota/security errors. */
const _writeLocalCache = (cleanPath: string, data: unknown): void => {
  try {
    if (typeof localStorage !== TYPE_STRINGS.UNDEFINED && data !== null && data !== undefined) {
      localStorage.setItem(CACHE_STORAGE_KEYS.FB_CACHE_PREFIX + cleanPath, JSON.stringify(data))
    }
  } catch {
    // Quota exceeded fallback
  }
}

/**
 * Fetches a node via the RTDB REST endpoint and mirrors it to localStorage.
 * Snapshot revalidation is background work: once the boot chunk has already
 * painted content, its live-check requests must not compete with the hero,
 * fonts, or route chunks for the constrained first-load queue.
 * @param cleanPath Normalized RTDB node path.
 * @param background Whether this is a low-priority stale-while-revalidate refresh.
 */
const _fetchNetwork = async (cleanPath: string, background = false): Promise<unknown> => {
  const init: RequestInit = background
    ? { priority: MEDIA_ATTRS.FETCH_PRIORITY_LOW as RequestPriority }
    : {}

  const res = await fetch(
    `${CDN_URLS.FIREBASE_DB}${CHAR_STRINGS.SLASH}${cleanPath}${CHAR_STRINGS.JSON_EXT}`,
    init
  )

  if (!res.ok) throw new Error(`HTTP ${res.status}`)

  const data = await res.json()

  _writeLocalCache(cleanPath, data)

  return data
}

/**
 * Reads a database node.
 *
 * Static first: translation paths resolve instantly from the build-time
 * snapshot of database.json, then revalidate against Firebase in the
 * background. When the live value differs, the cache is updated and every
 * registered `onUpdate` fires — each caller that passed one gets the
 * callback, including callers that hit an already-cached promise, so a
 * remounted reader still re-renders with CMS edits made after the last
 * deploy. Non-translation paths go straight to the network with the
 * localStorage copy as offline fallback.
 */
export const fetchFirebaseDb = async (
  path: string,
  onUpdate?: (_snapshot: DbSnapshot) => void
): Promise<DbSnapshot> => {
  const cleanPath = path.startsWith(CHAR_STRINGS.SLASH) ? path.slice(1) : path

  if (onUpdate) {
    const subs = _dbSubs.get(cleanPath) || new Set()

    subs.add(onUpdate)

    _dbSubs.set(cleanPath, subs)
  }

  const hit = _dbCache.get(cleanPath)

  if (hit) {
    return hit
  }

  const promise = (async (): Promise<DbSnapshot> => {
    const boot = await _fromBootstrap(cleanPath)

    if (boot !== undefined) {
      const snapshot = _snapshot(boot)

      const serialized = _sortedStringify(boot)

      _fetchNetwork(cleanPath, true)
        .then((live) => {
          // A missing live node must not wipe content rendered from the
          // snapshot (e.g. locales not yet pushed to Firebase).
          if (live === null || live === undefined) return

          if (_sortedStringify(live) === serialized) return

          const fresh = _snapshot(live)

          _dbCache.set(cleanPath, Promise.resolve(fresh))

          _dbSubs.get(cleanPath)?.forEach((cb) => {
            try {
              cb(fresh)
            } catch {
              // One subscriber's throw must not starve the rest — the
              // fetch's own catch already swallows this arm's errors.
            }
          })
        })
        .catch(() => {})

      return snapshot
    }

    const cachedData = _readLocalCache(cleanPath)

    try {
      return _snapshot(await _fetchNetwork(cleanPath))
    } catch {
      return cachedData !== null ? _snapshot(cachedData) : _snapshot(null)
    }
  })()

  _dbCache.set(cleanPath, promise)

  return promise
}
