/**
 * @file tokens/media/dimensions.js
 * @description Canonical pixel dimensions + media timing tokens split per
 * subsystem — grouped subsets of MEDIA_DIMENSIONS.
 */

/**
 * Canonical pixel dimensions + media timing tokens split per subsystem. Sole declaration site — consumers import members
 * from this frozen map rather than re-declaring the literals
 * (zero-hardcoding rule).
 */
export const COVER_DIMENSIONS = Object.freeze({
  COVER_WIDTH: 1600,
  COVER_HEIGHT: 900,
  COVER_HEIGHT_WIDE: 798,
  FHD_WIDTH: 1920,
  FHD_HEIGHT: 1080,
  FHD_WIDTH_STR: '1920',
})

/**
 * Frozen generic dimension map — sole declaration site for these tokens; consumers read
 * members and never re-declare the strings (zero-hardcoding rules 4–5). Object.freeze makes
 * the token contract immutable at runtime.
 */
export const GENERIC_DIMENSIONS = Object.freeze({
  DEFAULT_WIDTH: 800,
  DEFAULT_HEIGHT: 450,
  PROFILE_SIZE: 200,
  /** Fallback intrinsic px for award-icon images when the CMS row omits width/height — declares a stable box so lazy loads don't shift layout. */
  AWARD_ICON_SIZE: 60,
  /** Fallback intrinsic height for media items missing `size` — portrait-leaning so the aspect projection stays conservative */
  ITEM_FALLBACK_HEIGHT: 1200,
  /** Natural-height ceiling for packed-card layout — full-page
   *  screenshots (4-6k px tall) would otherwise pack into multi-wall
   *  slivers; the pack treats taller sources as this height so the tile
   *  shows a top-anchored cover crop instead. */
  MAX_NATURAL_HEIGHT: 2560,
  /** Natural-width ceiling for packed-card layout — ultrawide captures
   *  (multi-monitor playground screenshots, 5-7k px wide) would
   *  otherwise clamp to a full-wall banner strip; the pack treats
   *  wider sources as this width so the tile packs inside the wall
   *  rhythm and cover-crops the sides. */
  MAX_NATURAL_WIDTH: 2560,
})

/** Image decode budgets shared by progressive media pipelines. */
export const IMAGE_DIMENSIONS = Object.freeze({
  /** 4096² pixels: preserves the former memory ceiling without rejecting tall, narrow screenshots. */
  MAX_DECODE_PIXELS: 4096 * 4096,
  /**
   * CSS-pixel media-box edge at/below which a ladder climb skips the
   * heaviest rungs (original + uncompressed). Matches the 768px
   * `-mobile` cover tier: a box this small can never resolve the extra
   * resolution a top rung carries, so the bytes are pure waste.
   */
  SMALL_BOX_PX: 768,
  /**
   * Downscale factor at which the already-painted q3 thumb is visually
   * indistinguishable in its box: the CDN quality rungs keep the source's
   * full pixel dimensions, so once the source is at least 2× the rendered
   * device box on both axes, climbing compression quality buys no visible
   * detail after browser downsampling and only multiplies transfer/decode.
   */
  DOWNSCALE_QUALITY_SKIP: 2,
})

/**
 * Frozen video dimension map — sole declaration site for these tokens; consumers read
 * members and never re-declare the strings (zero-hardcoding rules 4–5). Object.freeze makes
 * the token contract immutable at runtime.
 */
export const VIDEO_DIMENSIONS = Object.freeze({
  VIDEO_DEFAULT_WIDTH: 640,
  VIDEO_DEFAULT_HEIGHT: 360,
})

/**
 * Frozen IntersectionObserver visibility fractions for media figures —
 * `VIDEO_OBSERVER_THRESHOLD` (0.15) is the share of the video box that
 * must be on-screen before its poster/stream attach is even scheduled;
 * `IMAGE_OBSERVER_THRESHOLD` (0.01) is the hair-trigger for the lazy
 * high-res climb and the wider CDN warm band, whose generous rootMargins
 * do the real prefetch shaping.
 */
export const MEDIA_OBSERVER_THRESHOLDS = Object.freeze({
  VIDEO_OBSERVER_THRESHOLD: 0.15,
  IMAGE_OBSERVER_THRESHOLD: 0.01,
})

/**
 * Frozen flag-icon geometry map — flag images are drawn at small pixel
 * sizes where every px counts: NAV (18×13) for the locale picker, DIALOG
 * (60×44) for the language dialog, SPLIT widths for the half-flag
 * divider, and `FLAG_DEFAULT_ASPECT` 1.5 (3:2, the most common national
 * flag ratio) as the fallback when a flag lacks intrinsic dims.
 */
export const FLAG_DIMENSIONS = Object.freeze({
  FLAG_NAV_WIDTH: 18,
  FLAG_NAV_HEIGHT: 13,
  FLAG_SMALL_THRESHOLD: 25,
  FLAG_DEFAULT_ASPECT: 1.5,
  FLAG_NAV_SPLIT_WIDTH: 8,
  FLAG_DIALOG_WIDTH: 60,
  FLAG_DIALOG_HEIGHT: 44,
  FLAG_DIALOG_SPLIT_WIDTH: 33,
})

/**
 * Frozen nav dimension map — sole declaration site for these tokens; consumers read members
 * and never re-declare the strings (zero-hardcoding rules 4–5). Object.freeze makes the
 * token contract immutable at runtime.
 */
export const NAV_DIMENSIONS = Object.freeze({
  BURGER_CANVAS_SIZE: 68,
})

/**
 * Frozen mosaic dimension map — sole declaration site for these tokens; consumers read
 * members and never re-declare the strings (zero-hardcoding rules 4–5). Object.freeze makes
 * the token contract immutable at runtime.
 */
export const MOSAIC_DIMENSIONS = Object.freeze({
  MOSAIC_DESKTOP_WIDTH: 1920,
  MOSAIC_MOBILE_WIDTH: 768,
  MOSAIC_DESKTOP_HEIGHT: 913,
  MOSAIC_MOBILE_HEIGHT: 340,
  MOSAIC_MOBILE_WIDTH_STR: '768',
  MOSAIC_DESKTOP_HEIGHT_STR: '913',
  MOSAIC_MOBILE_HEIGHT_STR: '340',
})

/**
 * Frozen gravatar map — sole declaration site for these tokens; consumers read members and
 * never re-declare the strings (zero-hardcoding rules 4–5). Object.freeze makes the token
 * contract immutable at runtime.
 */
export const GRAVATAR_SIZES = Object.freeze({
  GRAVATAR_SIZE_1X: 200,
  GRAVATAR_SIZE_2X: 300,
  GRAVATAR_SIZE_3X: 400,
  /**
   * Cover-star rung — the printed issue's portrait plate re-requests the
   * about photo at Gravatar's service ceiling (2048px) so the full-width
   * plate holds print density on an A4 sheet.
   */
  GRAVATAR_COVER: 2048,
})

/**
 * Frozen scroll-timing map (ms) — `SCROLL_DURATION_FULL` paces animated
 * page scrolls, `SCROLL_DURATION_REDUCED` is the slower ramp under
 * prefers-reduced-motion (longer, gentler rather than instant so the jump
 * stays perceivable), `SCROLL_INIT_DELAY` defers scroll restoration until
 * after first paint settles.
 */
export const SCROLL_TIMINGS = Object.freeze({
  SCROLL_DURATION_FULL: 1000,
  SCROLL_DURATION_REDUCED: 2500,
  SCROLL_INIT_DELAY: 500,
})

/**
 * Frozen draw-text timing map (ms + observer fraction) — caps and defaults
 * for the per-character staggered reveal: `EXTRA_MS` is the slack after the
 * last char's scheduled start before spans collapse (no upper clamp — an
 * ordered document legitimately schedules items seconds out), `WORD_MAX_DELAY`/
 * `DEFAULT_DELAY` shape the per-word stagger, `OBSERVER_THRESHOLD` (0.05)
 * is the IntersectionObserver visibility fraction that triggers a draw,
 * and the `MENU_LABEL_*` triple paces nav-item labels so each item's
 * underline lands right after its last character.
 */
export const DRAW_TIMINGS = Object.freeze({
  DRAW_ANIM_EXTRA_MS: 800,
  DRAW_WORD_MAX_DELAY: 120,
  DRAW_DEFAULT_DELAY: 100,
  // Touch-primary reveal: the _mobile.scss light fade (0.45s) replaces the
  // per-char schedule — done-time is the fade plus slack, not char math,
  // so --done-gated styles (link underline restore) land promptly. Keep
  // DRAW_FADE_MS in sync with the draw-text-fade duration in
  // core/sass/components/media/draw-text/_mobile.scss.
  DRAW_FADE_MS: 450,
  DRAW_FADE_SLACK_MS: 100,
  DRAW_OBSERVER_THRESHOLD: 0.05,
  // calcDrawTextDelay target + clamps: the animation aims to finish within
  // TARGET_MS; per-char delay is clamped so long text stays brisk (≥1ms)
  // and short text doesn't stall (≤22ms). INDEX_STEP_MS is the per-word
  // positional nudge inside calcDrawTextOffset; FALLBACK_DELAY serves
  // non-array inputs.
  DRAW_TARGET_MS: 1500,
  DRAW_DELAY_MIN_MS: 1,
  DRAW_DELAY_MAX_MS: 22,
  DRAW_INDEX_STEP_MS: 30,
  DRAW_FALLBACK_DELAY: 14,
  // Handwriting pace for sentence-level reveals (about bio): a new char
  // starts every ~2 frames at 60Hz — visibly sequential "one char at a
  // time", while sentences queue back-to-back on the ordered clock.
  DRAW_SENTENCE_CHAR_DELAY: 30,
  // Menu labels: per-char draw pace, per-item stagger, base delay before the
  // first item starts — the item underline uses these to land after the last char.
  MENU_LABEL_CHAR_DELAY: 45,
  MENU_LABEL_STAGGER_MS: 140,
  MENU_LABEL_OFFSET_MS: 400,
})
