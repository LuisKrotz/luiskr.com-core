/**
 * @file media-manifest-cover-failure-tails.test.js
 * @description Coverage tail for the covers-only probe failure contract —
 * network rejection, non-ok response, retry after a cleared pending promise,
 * and a non-array JSON payload settling as an empty scoped manifest. Module
 * state is per test file so the sequence can exercise one latched instance.
 */
import { jest } from '@jest/globals'
import { CDN_URLS } from '@core/tokens/media/urls.js'
import { MEDIA } from '@core/tokens/media/suffixes.js'

describe('media cover manifest failure tails', () => {
  test('rejection and non-ok responses retry; non-array JSON manifests empty', async () => {
    const realFetch = globalThis.fetch

    globalThis.fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ok: false, status: 404 })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ unexpected: true }) })

    const m = await import('@core/utils/media/manifest.js')
    const fired = jest.fn()

    m.onCoverManifest(fired)

    await m.initCoverManifest()

    expect(m.coverManifestReady()).toBe(false)
    expect(m.coverManifestFailed()).toBe(true)
    expect(fired).toHaveBeenCalledTimes(1)

    await m.initCoverManifest()

    expect(m.coverManifestReady()).toBe(false)
    expect(m.coverManifestFailed()).toBe(true)
    expect(fired).toHaveBeenCalledTimes(2)

    await m.initCoverManifest()

    expect(globalThis.fetch).toHaveBeenCalledTimes(3)
    expect(m.coverManifestReady()).toBe(true)
    expect(m.coverManifestFailed()).toBe(false)
    expect(fired).toHaveBeenCalledTimes(3)
    expect(m.mediaKeyExists(`${CDN_URLS.CDN_BASE}covers/absent${MEDIA.EXT}`)).toBe(false)

    globalThis.fetch = realFetch
  })
})
