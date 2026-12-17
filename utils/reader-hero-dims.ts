/**
 * @file utils/reader-hero-dims.ts
 * @description Reader-to-runtime hero dimension handoff — prerendered
 * project pages already carry the CMS cover's intrinsic width/height on
 * their first media figure. Capturing that box before the parked article
 * leaves the document lets the live skeleton reserve the same aspect
 * ratio while Firebase data is still resolving, removing the otherwise
 * generic-ratio hero jump on direct media-heavy landings.
 */

import { HTML_TAGS } from '../tokens/elements/html.js'
import { MEDIA_ATTRS } from '../tokens/attrs/media.js'
import { READER_STRINGS } from '../tokens/strings/reader.js'
import { TYPE_STRINGS } from '../tokens/strings/types.js'
import { ROUTE_PATHS } from '../tokens/routes/paths.js'

/** Intrinsic media dimensions as `[width, height]` CSS pixels. */
export type ReaderHeroDims = readonly [number, number]

/**
 * Parses one positive intrinsic dimension attribute. Zero marks an
 * absent, malformed, or unusable value without throwing on static markup
 * variants.
 * @param value Raw HTML width/height attribute.
 * @returns Positive integer dimension, or zero when absent/invalid.
 */
const positiveAttrDimension = (value: string | null): number => {
  const parsed = Number.parseInt(String(value), 10)

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

/**
 * Validates one number as a usable positive intrinsic dimension.
 * @param value Candidate dimension.
 * @returns True when the value is finite and greater than zero.
 */
const positiveDimension = (value: unknown): value is number =>
  typeof value === TYPE_STRINGS.NUMBER && Number.isFinite(value) && (value as number) > 0

/**
 * Reads the mutable window surface used for the prerender handoff. The
 * key lives in `READER_STRINGS` so writer and reader share one literal.
 * @returns Window as a key/value record.
 */
const handoffWindow = (): Record<string, unknown> => window as unknown as Record<string, unknown>

/**
 * Captures the first paintable media figure dimensions from the parked
 * static article. Project pages emit their cover first; pages without
 * media simply leave no handoff value. Running outside a browser is a
 * no-op so tests and build-time evaluation can import the module safely.
 * @param article Parked reader article before it is hoisted offscreen.
 * @param routeSegments Locale-stripped pathname segments. Only a project
 * index route qualifies: media watch pages lead with the deep-linked
 * asset, not the project cover, so their first figure must not seed the
 * hero skeleton.
 */
export const stampReaderHeroDims = (article: HTMLElement, routeSegments: string[]): void => {
  if (typeof window === TYPE_STRINGS.UNDEFINED) return

  const projectIndex =
    routeSegments[0] === ROUTE_PATHS.PORTFOLIO_SEGMENT && routeSegments.length === 2

  if (!projectIndex) return

  const media = article.querySelector(
    `${HTML_TAGS.FIGURE} ${HTML_TAGS.IMG}[${MEDIA_ATTRS.WIDTH}][${MEDIA_ATTRS.HEIGHT}], ${HTML_TAGS.FIGURE} ${HTML_TAGS.VIDEO}[${MEDIA_ATTRS.WIDTH}][${MEDIA_ATTRS.HEIGHT}]`
  )

  if (!media) return

  const width = positiveAttrDimension(media.getAttribute(MEDIA_ATTRS.WIDTH))
  const height = positiveAttrDimension(media.getAttribute(MEDIA_ATTRS.HEIGHT))

  if (!width || !height) return

  handoffWindow()[READER_STRINGS.WINDOW_HERO_DIMS] = [width, height]
}

/**
 * Reads the captured hero dimensions, validating the tuple because the
 * window surface is mutable. Absent or malformed values read as no
 * handoff rather than poisoning layout math.
 * @returns Positive `[width, height]` pair, or null when unavailable.
 */
export const readerHeroDims = (): ReaderHeroDims | null => {
  if (typeof window === TYPE_STRINGS.UNDEFINED) return null

  const dims = handoffWindow()[READER_STRINGS.WINDOW_HERO_DIMS]

  if (!Array.isArray(dims)) return null

  const [width, height] = dims

  return positiveDimension(width) && positiveDimension(height) ? [width, height] : null
}

/**
 * Reads the captured hero dimensions with a deterministic fallback. The
 * branch lives here so media renderers can stay declarative and tests
 * only need to cover the handoff contract once.
 * @param fallbackWidth Width used when no prerendered media was captured.
 * @param fallbackHeight Height used when no prerendered media was captured.
 * @returns Captured dimensions or the provided fallback pair.
 */
export const readerHeroDimsOr = (fallbackWidth: number, fallbackHeight: number): ReaderHeroDims =>
  readerHeroDims() || [fallbackWidth, fallbackHeight]
