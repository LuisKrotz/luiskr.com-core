/**
 * @file tokens/starfield/media-dates.ts
 * @description Verified GCS `timeCreated` upload timestamps for star-field
 * dossier video assets hosted under `public/_v3/experiments/star-field/media/`.
 *
 * Shared by static emitters (`build-locale-pages.mjs`, `generate-sitemap.js`)
 * and runtime JSON-LD (`core/utils/schema.ts`) so every star-field
 * `VideoObject` emits a real ISO 8601 `uploadDate` and every sitemap video
 * block emits a matching `<video:publication_date>`.
 */

/** Bucket-relative path prefix for star-field dossier media assets. */
export const STAR_MEDIA_PATH_PREFIX = 'experiments/star-field/media/'

/**
 * Verified GCS object `timeCreated` ISO 8601 timestamps keyed by path
 * relative to `STAR_MEDIA_PATH_PREFIX`.
 */
export const STAR_VIDEO_UPLOAD_DATES: Readonly<Record<string, string>> = Object.freeze({
  'crab-nebula/video-1.mp4': '2026-10-10T18:30:30Z',
  'earth/video-1.mp4': '2026-10-10T18:31:12Z',
  'jupiter/video-1.mp4': '2026-10-10T18:30:04Z',
  'milky-way/video-1.mp4': '2026-10-10T18:30:37Z',
  'pluto/video-1.mp4': '2026-10-10T18:30:03Z',
  'saturn/video-1.mp4': '2026-10-10T18:31:00Z',
  'sun/vid-1.mp4': '2026-10-10T18:28:53Z',
  'venus/video-1.mp4': '2026-10-10T18:30:11Z',
})

/**
 * Looks up the verified GCS upload timestamp for a star-field video URL.
 * @param src - Absolute or bucket-relative video URL.
 * @returns ISO 8601 upload timestamp when known, otherwise `undefined`.
 */
export const starVideoUploadDateOf = (src?: string): string | undefined => {
  if (!src) return undefined

  const idx = src.indexOf(STAR_MEDIA_PATH_PREFIX)

  if (idx < 0) return undefined

  const key = src.slice(idx + STAR_MEDIA_PATH_PREFIX.length)

  return STAR_VIDEO_UPLOAD_DATES[key]
}
