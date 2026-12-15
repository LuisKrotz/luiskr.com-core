/**
 * @file tokens/css/card-stack.js
 * @description Card-stack CSS custom-property names — grouped subset
 * of CSS_PROPS.
 */

/**
 * Card-stack-related CSS custom-property names. Sole declaration site —
 * consumers import members from this frozen map rather than re-declaring
 * the literals (zero-hardcoding rule).
 */
export const CARD_STACK_CSS_PROPS = Object.freeze({
  /** Negative animation-delay (in ms) written on arm/resume/lap
   *  transitions so the CSS SVG border/rim countdown syncs with the
   *  banked JS clock without per-frame style invalidations. */
  CARD_STACK_TIMER_DELAY: '--card-stack-timer-delay',
})
