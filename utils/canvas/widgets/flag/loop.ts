/**
 * @file flag-loop.ts
 * @description Render loop + fallback transitions for FlagWebGL: the
 * requestAnimationFrame ticker, single-frame static render for reduced
 * motion, hover-level easing, and the WebGL→fallback switch on context
 * loss or init failure.
 */

import { STATE_CLASSES } from '@core/tokens/classes/state.js'
import { STATE_STRINGS } from '@core/tokens/strings/state.js'
import { FRAME_BUDGET } from '@core/tokens/motion/frame-budget.js'
import store from '@core/store.js'
import { framePool } from '../../../motion/frame.js'
import { flagRenderer } from './renderer.js'
import { wasmAnimType } from './anim.js'
import type { FlagWebGL } from '../flag-webgl.js'

/** Switches to the non-WebGL path (CSS class on the host / Canvas2D) — used on context loss or init failure. */
export function triggerFlagFallback(flag: FlagWebGL): void {
  flag.useWebGL = false

  if (flag.animId) {
    framePool.cancel(flag.animId)

    flag.animId = null
  }

  if (flag.renderer) {
    flagRenderer.release()

    flag.renderer = null
  }

  // init() reaches here with no canvas at all — guard before touching it.
  if (flag.canvas) {
    flag.canvas.style.display = STATE_STRINGS.NONE

    flag.canvas.classList.add(STATE_CLASSES.IS_FALLBACK)
  }
}

/** Draws a single settled frame — used under reduced motion or when the loop is stopped. */
export function renderStaticFlag(flag: FlagWebGL): void {
  flag.hoverLevel = flag.isHovered ? 1.0 : 0.0

  const now = performance.now()

  if (flag.useWebGL && flag.isLoaded) {
    flag._renderWebGL(now)
  }
}

/** Per-frame wasm render: pushes hover/anim/split state + one frame tick. */
export function renderFlagWasm(flag: FlagWebGL, now: number): void {
  if (!flag._wasm) return

  const w = flag._wasm.widget as {
    set_state?: (h: number, a: number, s: number, x: number) => void
  }

  w.set_state?.(flag.hoverLevel, wasmAnimType(flag), flag.lang.cc2 ? 1.0 : 0.0, flag._splitPoint())

  const t = (now - flag.startTime) * 0.001

  // dt = time since the last painted frame — the crate accumulates.
  const dt = flag._wasmT ? t - flag._wasmT : t

  flag._wasmT = t

  flag._wasm.widget.frame(dt)
}

/** Per-frame WebGL render: updates time/hover uniforms and draws the quad. */
export function renderFlagWebGL(flag: FlagWebGL, now: number): void {
  // Purged (offscreen) flags have no renderer — not a failure, just idle.
  if (flag._paused) return

  if (flag._wasm) {
    renderFlagWasm(flag, now)

    return
  }

  if (!flag.renderer?.gl) {
    flag._triggerFallback()

    return
  }

  // The shared renderer blits real pixels only when draw() commits —
  // the painted gate is what lets the DOM swap out the SVG fallback.
  if (flag.renderer.draw(flag, (now - flag.startTime) * 0.001)) {
    flag.canvas.classList.remove(STATE_CLASSES.IS_FALLBACK)
    flag.canvas.classList.add(STATE_CLASSES.IS_PAINTED)
  }
}

/** Starts the shared-pool render loop (skipped under reduced motion). */
export function animateFlag(flag: FlagWebGL): void {
  if (flag._paused) return

  if (store.getters.getReducedMotion()) {
    if (flag.animId) {
      framePool.cancel(flag.animId)

      flag.animId = null
    }

    flag._renderStatic()

    return
  }

  flag.animId = framePool.request(flag._frameTick)

  const now = performance.now()

  const targetH = flag.isHovered ? 1.0 : 0.0

  flag.hoverLevel += (targetH - flag.hoverLevel) * 0.12

  if (flag.useWebGL && flag.isLoaded) {
    // Ambient throttle: sixteen idle flags repainting the wave at native
    // refresh (120–240Hz) saturate the compositor — each paint is a GL
    // draw + 2D blit + texture upload. The wave is slow cloth motion, so
    // idle repaints cap at AMBIENT_CANVAS_MS and stagger across slots;
    // hover transitions bypass the cap and paint every frame.
    const interactive = flag.isHovered || flag.hoverLevel > FRAME_BUDGET.HOVER_SETTLE_EPSILON

    if (!interactive && flag._lastPaint && now - flag._lastPaint < FRAME_BUDGET.AMBIENT_CANVAS_MS)
      return

    const firstPaint = flag._lastPaint === 0

    flag._renderWebGL(now)

    if (!flag.canvas.classList.contains(STATE_CLASSES.IS_FALLBACK)) {
      flag._lastPaint = firstPaint
        ? now -
          (flag._staggerSlot * FRAME_BUDGET.AMBIENT_CANVAS_MS) / FRAME_BUDGET.FLAG_STAGGER_SLOTS
        : now
    }
  }
}
