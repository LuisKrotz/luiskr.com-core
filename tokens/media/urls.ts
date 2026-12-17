/**
 * @file tokens/media/urls.js
 * @description External base URLs split by function — grouped subsets of
 * URLS. All external URLs declared once — never inline in components.
 */

import { _K_SITE_URL } from '../base.js'

/**
 * Frozen cdn URL map — sole declaration site for these tokens; consumers read members and
 * never re-declare the strings (zero-hardcoding rules 4–5). Object.freeze makes the token
 * contract immutable at runtime.
 */
export const CDN_URLS = Object.freeze({
  CDN_BASE: 'https://storage.googleapis.com/luiskr.com/public/_v3/',
  FLAG_CDN: 'https://flagcdn.com/',
  FIREBASE_DB: 'https://luiskr-com.firebaseio.com',
  /** Build-time bucket key list — same-origin JSON, gates webp/webm <source> emission. */
  MEDIA_MANIFEST: '/meta/media-manifest.json',
  /** Covers-only key list — tiny critical probe the cardstack can await before the full inventory. */
  COVER_MEDIA_MANIFEST: '/meta/cover-manifest.json',
})

/**
 * Frozen social URL map — sole declaration site for these tokens; consumers read members and
 * never re-declare the strings (zero-hardcoding rules 4–5). Object.freeze makes the token
 * contract immutable at runtime.
 */
export const SOCIAL_URLS = Object.freeze({
  SITE: _K_SITE_URL,
  GITHUB: 'https://github.com/LuisKrotz',
  GITHUB_REPO: 'https://github.com/LuisKrotz/luiskr.com',
  LINKEDIN: 'https://www.linkedin.com/in/luis-kr%C3%B6tz/?locale=en_US',
  WHATSAPP: 'https://api.whatsapp.com/send?phone=+5551982274782',
  INSTAGRAM: 'https://www.instagram.com/j_luiskrotz',
})

/**
 * Frozen link-marker map — substring/protocol probes used to classify CMS
 * link rows (e.g. components/contact line1) without hardcoding the checks
 * at each consumer. Sole declaration site (zero-hardcoding rules 4–5).
 */
export const URL_MARKERS = Object.freeze({
  /** `mailto:` URI scheme — identifies the direct-email link row. */
  MAILTO: 'mailto:',
  /** `linkedin` hostname fragment — identifies the LinkedIn profile row. */
  LINKEDIN: 'linkedin',
})
