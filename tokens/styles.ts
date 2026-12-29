/**
 * @file @core/tokens/styles.js
 * @description BASE_HOST_STYLES — a compiled-in stylesheet injected into
 * EVERY component shadow root (prepended to each component's own ?inline
 * SCSS in BaseComponent._renderInitial). It carries the universal rules
 * that must exist no matter which component mounts first:
 *   - `:host` display/font/color defaults so every element typesets correctly;
 *   - the skeleton shimmer system (all `skeleton-*` selectors + the
 *     `skeleton-shimmer` keyframes and the `skeleton-content-in` fade that
 *     plays when real content replaces a placeholder);
 *   - the global reduced-motion kill-switch (`0.001ms` durations) so both
 *     the OS preference and the in-app toggle freeze all animation.
 * Selectors are assembled from `_SKEL`-derived fragments so the class
 * spellings match CLASSES tokens in constants.js by construction.
 *
 * The visually-hidden `.sr-only` rule is AUTHORED in SCSS —
 * `core/sass/base/structure/_a11y.scss` — and arrives here as compiled
 * `?inline` text (adopted-stylesheets rule: CSS rules are never authored
 * as JS declaration payloads). The keyboard focus-ring + scroll-margin
 * rules in `structure/_focus.scss` travel the same path so every shadow
 * root's tabbables carry the document's focus contract. Both partials
 * are also @imported by `_structure.scss` for the document sheet, so
 * one authored rule covers light-DOM nodes and every shadow root
 * uniformly. In Jest the imports resolve to '' via the style mock.
 */

import A11Y_BASE_STYLES from '@core/sass/base/structure/_a11y.scss?inline'
import FOCUS_BASE_STYLES from '@core/sass/base/structure/_focus.scss?inline'
import TIER_GATE_STYLES from '@core/sass/base/structure/_tier-gate.scss?inline'

/** 'skeleton' block fragment — the root every skeleton class composes from. */
const _SKEL = 'skeleton'
/** 'footer' fragment — footers inside skeleton selector composition. */
const _FOOTER = 'footer'
/** 'note' fragment — footnote rows inside skeleton footer selectors. */
const _NOTE = 'note'
/** 'title' fragment — heading placeholder variants. */
const _TITLE = 'title'
/** 'media' fragment — media-slot placeholders. */
const _MEDIA = 'media'
/** 'para' fragment — paragraph line placeholders (sized by % width). */
const _PARA = 'para'

/** '.skeleton' — the dotted class selector all skeleton rules descend from. */
const _D_SKEL = `.${_SKEL}`

/**
 * Every skeleton placeholder selector, comma-joined — kept as an array so
 * the ::before twin list below derives by map+join rather than a
 * hand-maintained second copy that could drift.
 */
const _SKEL_SELECTORS = [
  _D_SKEL,
  `${_D_SKEL}--shimmer`,
  `${_D_SKEL}-cover`,
  `${_D_SKEL}-placeholder`,
  `${_D_SKEL}--${_MEDIA}`,
  `${_D_SKEL}-${_MEDIA}`,
  `${_D_SKEL}--${_TITLE}`,
  `${_D_SKEL}-${_TITLE}-sm`,
  `${_D_SKEL}-${_TITLE}-md`,
  `${_D_SKEL}-${_TITLE}-lg`,
  `${_D_SKEL}--hero`,
  `${_D_SKEL}--text-line`,
  `${_D_SKEL}-${_PARA}-full`,
  `${_D_SKEL}-${_PARA}-94`,
  `${_D_SKEL}-${_PARA}-98`,
  `${_D_SKEL}-${_PARA}-65`,
  `${_D_SKEL}-section-${_TITLE}`,
  `${_D_SKEL}-badge`,
  `${_D_SKEL}-${_FOOTER}-link`,
  `${_D_SKEL}-${_FOOTER}-${_NOTE}-1`,
  `${_D_SKEL}-${_FOOTER}-${_NOTE}-2`,
].join(', ')

/**
 * The ::before twins of _SKEL_SELECTORS — the shimmer is painted on a
 * pseudo-element so it layers above `color:transparent` reserve text but
 * below injected content. Derived by transform so both lists can never
 * diverge.
 */
const _SKEL_BEFORE_SELECTORS = _SKEL_SELECTORS
  .split(', ')
  .map((s) => `${s}::before`)
  .join(', ')

/**
 * The base stylesheet string injected into every component shadow root.
 * UX notes per rule group:
 *  - `:host { display:block; font-family/color }` — every component is a
 *    block-level, correctly-typeset box by default;
 *  - `skeleton-*` — grey placeholder boxes with a diagonal shimmer
 *    (::before gradient sweeping left→right every 1.8s) so loading feels
 *    alive; `color: transparent` hides the reserve-space text;
 *  - `skeleton-content-in` — 0.45s fade when real content lands;
 *  - reduced-motion — collapses all animation/transition durations to
 *    ~0ms so motion-sensitive users see instant state changes.
 */
export const BASE_HOST_STYLES = Object.freeze(
  `${A11Y_BASE_STYLES}
${FOCUS_BASE_STYLES}
${TIER_GATE_STYLES}
:host { display: block; font-family: var(--font-primary); color: var(--text-primary); box-sizing: border-box; }
:host > [data-content] { display: contents; }
@keyframes ${_SKEL}-shimmer { 0% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }
${_SKEL_SELECTORS} { position: relative; overflow: hidden; background: var(--skel-bg-1); color: transparent; user-select: none; }
${_SKEL_BEFORE_SELECTORS} { content: ""; position: absolute; inset: 0; background: linear-gradient(105deg, transparent 30%, var(--skel-bg-2) 45%, var(--skel-bg-2) 55%, transparent 70%); transform: translateX(-100%); animation: ${_SKEL}-shimmer 1.8s linear infinite; will-change: transform; pointer-events: none; }
${_D_SKEL}--round { border-radius: 50%; }
${_D_SKEL}--block { display: block; }
@keyframes ${_SKEL}-content-in { from { opacity: 0; } to { opacity: 1; } }
${_D_SKEL}-content-in > * { animation: ${_SKEL}-content-in 0.45s cubic-bezier(0.22, 1, 0.36, 1); }
:host-context(html.reduced-motion) *, :host-context(html.reduced-motion) *::before, :host-context(html.reduced-motion) *::after { animation-duration: 0.001ms; animation-iteration-count: 1; transition-duration: 0.001ms; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.001ms; animation-iteration-count: 1; transition-duration: 0.001ms; } }`
)
