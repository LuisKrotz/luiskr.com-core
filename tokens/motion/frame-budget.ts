/**
 * @file tokens/motion/frame-budget.ts
 * @description Animation frame-budget constants — the per-frame work
 * ceiling every render-loop path must stay under. Sole declaration
 * site (zero-hardcoding rule): consumers import these instead of
 * re-declaring millisecond literals.
 */

/**
 * Animation frame budgets in milliseconds. The site targets high-rate
 * displays: mobile renders at ≥120Hz (8.33ms/frame) and desktop at
 * ≥240Hz (4.16ms/frame). Per-frame JS work (rAF callbacks, pointermove
 * handlers that touch visual state, tick math) must complete inside
 * these ceilings — anything heavier routes through worker/WASM/GPU
 * paths per the perf-compute-offload conventions.
 */
export const FRAME_BUDGET = Object.freeze({
  /** Mobile floor — 120Hz ⇒ ~8.33ms per frame. */
  MOBILE_MS: 1000 / 120,
  /** Desktop floor — 240Hz ⇒ ~4.17ms per frame. */
  DESKTOP_MS: 1000 / 240,
  /** Mobile refresh floor the animation gate enforces, in Hz. */
  MOBILE_HZ: 120,
  /** Desktop refresh floor the animation gate enforces, in Hz. */
  DESKTOP_HZ: 240,
  /** Media-heavy route floor — project pages dense with carousels and
   *  media figures cannot sustain the native-refresh bound under
   *  full-viewport raster pressure; the fluid-display minimum (60Hz) is
   *  the honest gate there — anything below it is a real regression. */
  HEAVY_ROUTE_HZ: 60,
  /** Ambient-canvas paint cap in milliseconds — idle decorative loops
   *  (the language-dialog flag wave and its kin) repaint at ~30Hz instead
   *  of native refresh. The wave is a slow cloth motion: 30Hz reads as
   *  fluid, while painting at 120–240Hz multiplies GL draws, 2D blits
   *  and compositor texture uploads several-fold for zero perceptual
   *  gain. Interactive transitions (hover ease-in/out) bypass the cap
   *  and render at native refresh. */
  AMBIENT_CANVAS_MS: 1000 / 30,
  /** Hover-level residue below which a flag counts as settled — the
   *  ease-out tail under this threshold is visually indistinguishable,
   *  so the ambient cap resumes. */
  HOVER_SETTLE_EPSILON: 0.01,
  /** Maximum cold SVG→GL texture uploads per frame inside FlagRenderer so
   *  opening <lang-dialog> spreads its 16 flag uploads across ~8 frames
   *  instead of causing a 300ms+ synchronous upload stall on frame 1. */
  FLAG_UPLOADS_PER_FRAME: 2,
  /** Phase slots across AMBIENT_CANVAS_MS so idle flags stagger repaints
   *  (~2 per frame) instead of all 16 slamming one frame tick. */
  FLAG_STAGGER_SLOTS: 8,
  /** Number of FlagWebGL instances mounted per rAF frame when opening
   *  <lang-dialog> so first paint and genie entrance stay non-blocking. */
  FLAG_MOUNT_BATCH: 4,
})
