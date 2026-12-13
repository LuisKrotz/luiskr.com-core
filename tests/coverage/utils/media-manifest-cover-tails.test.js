/**
 * @file media-manifest-cover-tails.test.js
 * @description Coverage tail for the covers-only manifest probe — success,
 * fetch dedupe, scoped key lookups, subscriber arrival, and the already-ready
 * synchronous subscription arm. Module state is per test file.
 */
import { jest } from '@jest/globals'
import { CDN_URLS } from '@core/tokens/media/urls.js'
import { MEDIA } from '@core/tokens/media/suffixes.js'
import { ATTR_VALUES } from '@core/tokens/attrs/values.js'

describe('media cover manifest tails', () => {
  const KEY = 'covers/unit-cover'
  const CDN_IMG = `${CDN_URLS.CDN_BASE}${KEY}${MEDIA.EXT}`
  const THUMB_KEY = `${KEY}${MEDIA.MOZ}${MEDIA.THUMB_SUFFIX}${MEDIA.EXT}`
  const THUMB_WEBP_KEY = `${KEY}${MEDIA.MOZ}${MEDIA.THUMB_SUFFIX}${MEDIA.WEBP_EXT}`

  test('covers-only success scopes derivative knowledge to cover keys', async () => {
    const realFetch = globalThis.fetch

    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => [
        `${KEY}${MEDIA.EXT}`,
        THUMB_KEY,
        THUMB_WEBP_KEY,
        `projects/not-a-cover${MEDIA.EXT}`,
      ],
    }))

    const m = await import('@core/utils/media/manifest.js')
    const skipped = jest.fn()
    const offSkipped = m.onCoverManifest(skipped)
    const fired = jest.fn()

    offSkipped()
    m.onCoverManifest(fired)

    expect(m.coverManifestReady()).toBe(false)
    expect(m.coverManifestFailed()).toBe(false)
    expect(m.mediaKeyExists(ATTR_VALUES.EMPTY)).toBe(false)

    const first = m.initCoverManifest()
    const second = m.initCoverManifest()

    await Promise.all([first, second])
    await m.initCoverManifest()

    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    expect(globalThis.fetch).toHaveBeenCalledWith(CDN_URLS.COVER_MEDIA_MANIFEST)
    expect(skipped).not.toHaveBeenCalled()
    expect(fired).toHaveBeenCalledTimes(1)
    expect(m.coverManifestReady()).toBe(true)
    expect(m.coverManifestFailed()).toBe(false)
    expect(m.mediaManifestReady()).toBe(false)

    // Covers resolve through the scoped probe; non-cover keys stay unknown
    // even if a malformed small manifest accidentally carries them.
    expect(m.mediaKeyExists(CDN_IMG)).toBe(true)
    expect(m.mediaKeyExists(`${CDN_URLS.CDN_BASE}${THUMB_KEY}`)).toBe(true)
    expect(m.mediaKeyExists(`${CDN_URLS.CDN_BASE}projects/not-a-cover${MEDIA.EXT}`)).toBe(false)
    expect(m.mediaKeyExists(`${CDN_URLS.CDN_BASE}covers/absent${MEDIA.EXT}`)).toBe(false)
    expect(m.webpIfExists(`${CDN_URLS.CDN_BASE}${THUMB_KEY}`)).toBe(
      `${CDN_URLS.CDN_BASE}${THUMB_WEBP_KEY}`
    )

    const variants = m.coverVariants(CDN_IMG)

    expect(variants.src).toBe(`${CDN_URLS.CDN_BASE}${THUMB_KEY}`)
    expect(variants.webp).toBe(`${CDN_URLS.CDN_BASE}${THUMB_WEBP_KEY}`)

    const late = jest.fn()
    const offLate = m.onCoverManifest(late)

    expect(late).toHaveBeenCalledTimes(1)
    expect(typeof offLate).toBe('function')

    offLate()

    globalThis.fetch = realFetch
  })
})
