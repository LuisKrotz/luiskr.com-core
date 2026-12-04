/**
 * @file utils/string.ts
 * @description Small pure string transforms — HTML stripping for
 * plain-text contexts (schema.org, meta descriptions, aria labels) and
 * slug/case helpers for id generation.
 */
import { ATTR_VALUES } from '@core/tokens/attrs/values.js'
import { MEDIA_SLUG_MAX_LENGTH } from '@core/tokens/routes/aliases.js'
import { CHAR_STRINGS } from '@core/tokens/strings/chars.js'
import { TYPE_STRINGS } from '@core/tokens/strings/types.js'

/**
 * Strips HTML tags iteratively to prevent malformed or nested tags from leaking.
 * A single `replace(/<[^>]*>/)` pass can leave a reconstructed tag behind
 * (input like `<scr<script>ipt>` collapses into `<script>`), so the loop
 * re-runs until the string is stable — this is the classic "iterated
 * sanitization" defense: each pass may expose a tag assembled from
 * fragments of the previous pass.
 * Pure ESM utility function, tree-shakeable.
 * @param str Raw markup-bearing text.
 * @returns Text with every `<…>` span removed.
 */
export const stripHtml = (str: string): string => {
  if (!str || typeof str !== TYPE_STRINGS.STRING) return ATTR_VALUES.EMPTY

  let prev: string

  let curr = str

  do {
    prev = curr

    curr = curr.replace(/<[^>]*>/g, ATTR_VALUES.EMPTY)
  } while (curr !== prev)

  return curr
}

/** Meta descriptions cap at ~160 chars — Google's SERP snippet budget. */
const META_DESCRIPTION_MAX = 160

/**
 * Word budget for a generated a11y heading — enough leading content to
 * identify the block in a heading list, short enough to stay a label.
 */
const HEADING_EXCERPT_WORDS = 8

/**
 * Builds a short heading from a block of content text: markup strips via
 * the iterated sanitizer, whitespace collapses, and the first
 * HEADING_EXCERPT_WORDS words are kept with a trailing ellipsis when the
 * text runs longer — the incipit names the block after its own content
 * ("Joining Dell on June 6th, 2022…") instead of a meaningless ordinal.
 * Returns '' for empty/non-string input so callers can fall back to a
 * generic localized label.
 * Pure ESM utility function, tree-shakeable.
 * @param text Raw block text (markup tolerated).
 * @returns Heading excerpt or ''.
 */
export const excerptHeading = (text: string): string => {
  const words = stripHtml(String(text || ATTR_VALUES.EMPTY))
    .replace(/\s+/g, CHAR_STRINGS.SPACE_CHAR)
    .trim()
    .split(CHAR_STRINGS.SPACE_CHAR)
    .filter(Boolean)

  if (!words.length) return ATTR_VALUES.EMPTY

  const head = words.slice(0, HEADING_EXCERPT_WORDS).join(CHAR_STRINGS.SPACE_CHAR)

  return words.length > HEADING_EXCERPT_WORDS ? `${head}${CHAR_STRINGS.ELLIPSIS}` : head
}

/**
 * Compacts markup-bearing CMS text into a meta-description string:
 * `<br>` collapses to a space (it is a line break, not a word boundary),
 * remaining tags strip via the iterated sanitizer, named/numeric entities
 * decode so `&nbsp;` doesn't survive into the content attribute, runs of
 * whitespace collapse to one space, and overlong text cuts at the last
 * word boundary inside `max` — never mid-word.
 * Pure ESM utility function, tree-shakeable.
 * @param str Raw CMS text (may contain tags/entities).
 * @param max Character budget — defaults to the SERP limit.
 * @returns Plain-text description ≤ max chars.
 */
export const toMetaDescription = (str: string, max: number = META_DESCRIPTION_MAX): string => {
  const text = stripHtml(
    String(str || ATTR_VALUES.EMPTY).replace(/<br\s*\/?>/gi, CHAR_STRINGS.SPACE_CHAR)
  )
    .replace(/&nbsp;/gi, CHAR_STRINGS.SPACE_CHAR)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, CHAR_STRINGS.SPACE_CHAR)
    .trim()

  if (text.length <= max) return text

  const cut = text.slice(0, max)

  return cut.slice(0, Math.max(cut.lastIndexOf(CHAR_STRINGS.SPACE_CHAR), 0)).trim()
}

/** SERP title budget — longer titles truncate in Google and trigger
 *  search-console length warnings. */
export const SEO_TITLE_MAX = 60

/**
 * Cuts plain text at a word boundary inside `max`, adding an ellipsis only
 * when characters were dropped.
 * @param text Text to fit.
 * @param max Character budget.
 * @returns Text no longer than `max`.
 */
export const fitSeoText = (text: string, max: number): string => {
  const clean = String(text || ATTR_VALUES.EMPTY)
    .replace(/\s+/g, CHAR_STRINGS.SPACE_CHAR)
    .trim()

  if (clean.length <= max) return clean

  const cut = clean.slice(0, Math.max(1, max - 1))
  const boundary = cut.lastIndexOf(CHAR_STRINGS.SPACE_CHAR)

  return `${(boundary > 0 ? cut.slice(0, boundary) : cut).trim()}${CHAR_STRINGS.ELLIPSIS}`
}

/**
 * Middle-ellipsizes an over-budget media label, preserving both its
 * subject-establishing head and its distinguishing tail. Long documentary
 * captions commonly share either edge, so single-edge truncation made
 * distinct watch pages collide in search.
 * @param text Media caption to fit.
 * @param max Character budget.
 * @returns Caption no longer than `max`.
 */
export const fitSeoMediaLabel = (text: string, max: number): string => {
  const clean = String(text || ATTR_VALUES.EMPTY)
    .replace(/\s+/g, CHAR_STRINGS.SPACE_CHAR)
    .trim()

  if (clean.length <= max) return clean

  const headMax = Math.ceil((max - 1) * 0.6)
  const tailMax = max - 1 - headMax
  const head = clean.slice(0, headMax).trim()
  const tail = tailMax ? clean.slice(clean.length - tailMax).trim() : ATTR_VALUES.EMPTY

  return `${head}${CHAR_STRINGS.ELLIPSIS}${tail}`
}

/** Project-context budget inside a truncated watch title — long enough
 *  to keep portfolio names recognizable while preserving most of the SERP
 *  budget for the unique asset caption. */
const SEO_TITLE_PROJECT_MAX = 24

/**
 * Removes a redundant project-name prefix from a long media caption before
 * truncation — CMS captions often repeat the project title, spending the
 * SERP budget twice and pushing the asset's distinguishing words out.
 * @param label Media asset caption.
 * @param projectName Project display name.
 * @returns Caption without the redundant prefix when present.
 */
const mediaLabelWithoutProject = (label: string, projectName: string): string => {
  const cleanLabel = String(label || ATTR_VALUES.EMPTY)
    .replace(/\s+/g, CHAR_STRINGS.SPACE_CHAR)
    .trim()
  const cleanProject = String(projectName || ATTR_VALUES.EMPTY)
    .replace(/\s+/g, CHAR_STRINGS.SPACE_CHAR)
    .trim()

  if (!cleanProject || !cleanLabel.toLowerCase().startsWith(cleanProject.toLowerCase())) {
    return cleanLabel
  }

  return (
    cleanLabel
      .slice(cleanProject.length)
      .replace(/^[\s:;,–—|_-]+/, ATTR_VALUES.EMPTY)
      .trim() || cleanLabel
  )
}

/**
 * Builds a media watch-page title inside the SERP budget — asset first,
 * project second, brand last. The brand is a luxury afford only when
 * the complete title fits; long captions keep the project because it is
 * the distinguishing context. Kept in lockstep with build-time mediaTitleOf.
 * @param projectName Project display name.
 * @param label Media asset caption.
 * @param brand Site brand suffix.
 * @returns Fitted document title.
 */
export const mediaTitleFor = (projectName: string, label: string, brand: string): string => {
  const brandSuffix = ` ${CHAR_STRINGS.PIPE_SEP} ${brand}`
  const separator = ` ${CHAR_STRINGS.PIPE_SEP} `
  const full = `${label}${separator}${projectName}${brandSuffix}`

  if (full.length <= SEO_TITLE_MAX) return full

  const assetLabel = mediaLabelWithoutProject(label, projectName)
  const projectVersion = `${assetLabel}${separator}${projectName}`

  if (projectVersion.length <= SEO_TITLE_MAX) return projectVersion

  const projectLabel = fitSeoMediaLabel(projectName, SEO_TITLE_PROJECT_MAX)
  const projectSuffix = `${separator}${projectLabel}`
  const labelBudget = SEO_TITLE_MAX - projectSuffix.length

  return `${fitSeoMediaLabel(assetLabel, labelBudget)}${projectSuffix}`
}

/**
 * Escapes HTML-significant characters for safe insertion into innerHTML or
 * double-quoted attributes. `&` must be replaced first so the entities
 * emitted by the later replacements are not double-escaped.
 * Pure ESM utility function, tree-shakeable.
 * @param {string} str — raw text that may contain &, <, >, ", '
 * @returns {string} entity-escaped text safe for markup contexts
 */
export const escapeHtml = (str: string): string => {
  if (!str || typeof str !== TYPE_STRINGS.STRING) return ATTR_VALUES.EMPTY

  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Strips the executable surface from a raw HTML attribute string. Tokenizers
 * that re-emit authored markup (draw-text char spans) pass attribute text
 * through verbatim, so `on*=` event handlers and `javascript:`/`vbscript:`/
 * non-image `data:` URL schemes are removed before the string reaches
 * innerHTML. Presentation attributes (class, style, data-*, aria-*) pass
 * through untouched — this scrubs vectors, it does not allowlist attrs.
 * Pure ESM utility function, tree-shakeable.
 * @param {string} attrStr — raw attribute text captured between a tag name and `>`.
 * @returns {string} attribute text safe to embed inside a tag.
 */
export const sanitizeAttrString = (attrStr: string): string => {
  if (!attrStr || typeof attrStr !== TYPE_STRINGS.STRING) return ATTR_VALUES.EMPTY

  return attrStr
    .replace(/(\s|^)on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '$1')
    .replace(
      /(\s|^)((?:href|src|xlink:href|formaction|action|poster|cite|data|background|longdesc|usemap)\s*=\s*["']?)\s*(?:javascript|vbscript)\s*:[^"'\s>]*/gi,
      '$1$2'
    )
    .replace(
      /(\s|^)((?:href|src|xlink:href|formaction|action|poster|cite|data|background|longdesc|usemap)\s*=\s*["']?)\s*data\s*:(?!image\/(?:png|gif|webp|jpe?g|avif|bmp|x-icon|vnd\.microsoft\.icon)\b)[^"'\s>]*/gi,
      '$1$2'
    )
}

/**
 * Russian Cyrillic → Latin transliteration map for `slugify`. Media
 * labels exist per locale; without this step a Cyrillic-only caption
 * (e.g. "фон бренда") would slugify to '' — the deep link would never
 * be written, emitted, or sitemapped, dropping the item's indexable URL.
 * Must be copied byte-identically into the build-script slugify twins.
 */
const CYRILLIC_SLUG: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'ch',
  ш: 'sh',
  щ: 'sch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
}

/**
 * Converts a string into a clean, URL-safe and DOM-id-safe slug.
 * Pipeline: NFD-fold diacritics to ASCII → lowercase → transliterate
 * Cyrillic → trim → collapse every non-alphanumeric run to a single `-`
 * → strip edge dashes. e.g. "METCHA — Leather!" → "metcha-leather",
 * "Cecerelê: tour" → "cecerele-tour", "aboutmarco.com" →
 * "aboutmarco-com", "фон бренда" → "fon-brenda".
 * MUST stay byte-identical to the slugify in shared/scripts/build
 * (generate-sitemap.js + build-locale-pages.mjs): it computes the media
 * deep-link segment both at runtime (modal write/read) and at build
 * (emitted pages + sitemap URLs), so the two transforms have to agree
 * or indexed /portfolio/<p>/<media> links stop auto-opening.
 * @param text Display text to slug.
 * @returns URL/id-safe slug, or '' for non-string input.
 */
export const slugify = (text: string): string => {
  if (!text || typeof text !== TYPE_STRINGS.STRING) return ATTR_VALUES.EMPTY

  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ATTR_VALUES.EMPTY)
    .toLowerCase()
    .replace(/[а-яё]/g, (ch) => CYRILLIC_SLUG[ch])
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, ATTR_VALUES.EMPTY)
}

/**
 * Splits a paragraph into sentence runs for staged draw-text reveals.
 * A boundary is terminal punctuation (. ! ? …) followed by whitespace —
 * mid-word dots without a following space ("Three.js", CDN paths) never
 * split. The delimiter whitespace is consumed; callers join runs with a
 * real space node so inline wrapping is preserved. Text with no
 * boundary returns as a single run; empty input returns [].
 * @param text Raw paragraph text.
 * @returns Sentence strings in document order, whitespace-trimmed.
 */
export const splitDrawSentences = (text: string): string[] => {
  if (!text) return []

  // Split on (punct)(whitespace) with the punct captured — re-appending it
  // keeps each delimiter on its own run exactly like a lookbehind split,
  // but parses on every WebKit vintage (lookbehind is Safari 16.4+).
  const parts = text.split(/([.!?…])\s+/u)
  const runs: string[] = []

  for (let i = 0; i < parts.length; i += 2) runs.push(parts[i] + (parts[i + 1] ?? ''))

  return runs.map((s) => s.trim()).filter(Boolean)
}

/**
 * Assigns the canonical deep-link slug for one media item within a
 * project's traversal. Distinct captions can collapse to the same slug
 * ("Fórum 2020, Full page" vs "Fórum 2020: Full Page"), which used to
 * silently drop the second item's indexable URL everywhere. The first
 * occurrence keeps the base slug; later ones gain `-2`, `-3`, … in
 * document order — every labelled item stays uniquely addressable.
 * The base slug is first capped at MEDIA_SLUG_MAX_LENGTH so
 * prerendered dist paths stay under Windows MAX_PATH — the cap cuts at
 * the length then drops the trailing partial word (and a dangling
 * hyphen) so the slug always ends on a hyphen boundary; ordinal suffixes
 * disambiguate any collisions the cut introduces.
 * Callers iterate items in traversal order sharing one `seen` map; the
 * same map/count convention is mirrored in the build scripts
 * (generate-sitemap.js + build-locale-pages.mjs) so emitted file names,
 * sitemap <loc>s and runtime resolution agree.
 * @param seen Per-project base-slug → assigned-count map (mutated).
 * @param label The item's caption.
 * @returns The item's unique deep-link slug ('' when unslugifiable).
 */
export const mediaSlugSeq = (seen: Map<string, number>, label: string): string => {
  let base = slugify(label)

  if (base.length > MEDIA_SLUG_MAX_LENGTH) {
    base = base.slice(0, MEDIA_SLUG_MAX_LENGTH).replace(/-[^-]*$/u, ATTR_VALUES.EMPTY)
  }

  if (!base) return ATTR_VALUES.EMPTY

  let ordinal = seen.get(base) ?? 0
  let candidate

  // Reserve every generated ordinal as a slug in its own right. A caption
  // literally named "Tour 2" slugifies to the same `tour-2` a duplicate
  // "Tour" would generate, so allocation skips/reserves collisions instead
  // of letting two distinct assets share one watch URL.
  do {
    ordinal += 1
    candidate = ordinal === 1 ? base : `${base}-${ordinal}`
  } while (seen.has(candidate))

  seen.set(base, ordinal)

  if (candidate !== base) seen.set(candidate, 1)

  return candidate
}
