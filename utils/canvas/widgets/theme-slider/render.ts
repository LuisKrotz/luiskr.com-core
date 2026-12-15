/**
 * @file theme-slider-render.ts — render loop for the theme slider:
 * the RAF damped-spring animation (SLIDER_SPRING chase, ~4% elastic
 * overshoot), the static single-frame path used under reduced motion,
 * and the per-frame WebGL/Canvas2D draw.
 */

import { bindQuad } from '../../gl-program.js'
import { paintThemeSlider2D } from './paint-2d.js'
import { framePool } from '../../../motion/frame.js'
import { springStep } from '../../../motion/spring.js'
import { SLIDER_SPRING } from '@core/tokens/motion/slider.js'
import { FRAME_BUDGET } from '@core/tokens/motion/frame-budget.js'
import store from '@core/store.js'
import type { ThemeSliderWebGL } from '../theme-slider.js'

/**
 * Snap state to target and draw a single settled frame — used under
 * reduced motion or when the loop is stopped, so theme changes still
 * visibly apply without animating.
 */
export function renderStatic(host: ThemeSliderWebGL): void {
  host.currentP = host.targetP

  host.velP = 0

  host._animT = 0

  host.knobX = host._pToKnobX(host.currentP)

  // `gl || _wasm` — the wasm backend claims useWebGL without a GL context.
  if (host.useWebGL && (host.gl || host._wasm)) {
    renderWebGL(host, performance.now())
  } else if (host.ctx) {
    renderCanvas2D(host)
  }
}

/** Starts the shared-pool render loop (skipped under reduced motion). */
export function animate(host: ThemeSliderWebGL): void {
  if (store.getters.getReducedMotion()) {
    if (host.animId) {
      framePool.cancel(host.animId)

      host.animId = null
    }

    renderStatic(host)

    return
  }

  host.animId = framePool.request(host._frameTick)

  const now = performance.now()

  // Damped-spring chase — the shared semi-implicit integrator
  // (utils/motion/spring.ts). Dragging picks the critically-damped
  // regime (ζ=1: a ~50ms fluid lag behind the finger, no oscillation);
  // anything else picks the underdamped snap (ζ≈0.72: ~4% overshoot —
  // the elastic settle). dt is wall-clock so 120/240Hz displays get
  // identical motion; a suspended tab clamps to DT_MAX_S instead of
  // exploding the spring.
  const dt = host._animT
    ? Math.min((now - host._animT) * 0.001, SLIDER_SPRING.DT_MAX_S)
    : SLIDER_SPRING.DT_INIT_S

  host._animT = now

  springStep(
    host,
    host.isDragging ? SLIDER_SPRING.DRAG_K : SLIDER_SPRING.SNAP_K,
    host.isDragging ? SLIDER_SPRING.DRAG_C : SLIDER_SPRING.SNAP_C,
    dt
  )

  host.knobX = host._pToKnobX(host.currentP)

  if (host.useWebGL && (host.gl || host._wasm)) {
    const settled =
      !host.isDragging &&
      host.currentP === host.targetP &&
      host.velP === 0 &&
      (now - host.startTime) * 0.001 - host.rippleTime >= 0.6

    if (settled && host._lastPaint && now - host._lastPaint < FRAME_BUDGET.AMBIENT_CANVAS_MS) {
      return
    }

    host._lastPaint = now

    renderWebGL(host, now)
  } else if (host.ctx) {
    renderCanvas2D(host)
  }
}

/** Per-frame wasm render: pushes spring state + one frame tick. */
export function renderWasm(host: ThemeSliderWebGL, now: number): void {
  if (!host._wasm) return

  const w = host._wasm.widget as {
    set_state?: (progress: number, knobX: number) => void
  }

  w.set_state?.(host.currentP, host.knobX)

  const t = (now - host.startTime) * 0.001

  // dt = time since the last painted frame — the crate accumulates.
  const dt = host._wasmT ? t - host._wasmT : t

  host._wasmT = t

  host._wasm.widget.frame(dt)
}

/** Per-frame WebGL render: updates time/knob uniforms and draws the quad. */
export function renderWebGL(host: ThemeSliderWebGL, now: number): void {
  if (host._wasm) {
    renderWasm(host, now)

    return
  }

  const gl = host.gl

  if (!gl || !host.program || !host.quadBuffer) return

  gl.viewport(0, 0, host.canvas.width, host.canvas.height)

  gl.clearColor(0.0, 0.0, 0.0, 0.0)

  gl.clear(gl.COLOR_BUFFER_BIT)

  gl.useProgram(host.program)

  bindQuad(gl, host.quadBuffer, host.aPos)

  gl.uniform2f(host.uResolution, host.width, host.height)

  gl.uniform1f(host.uTime, (now - host.startTime) * 0.001)

  gl.uniform1f(host.uProgress, host.currentP)

  gl.uniform1f(host.uKnobX, host.knobX)

  gl.uniform1f(host.uRippleTime, host.rippleTime)

  gl.uniform1f(host.uRipplePos, host.ripplePos)

  gl.drawArrays(gl.TRIANGLES, 0, 6)
}

/**
 * Canvas2D fallback renderer — mirrors the shader's composition.
 * NOTE: `host.ctx` is never assigned in this class — _triggerFallback()
 * instead hides the canvas and activates the CSS/DOM fallback on the
 * wrapper. This path is dormant defensive code kept so a future caller
 * can supply a 2d context and still get a sensible scene.
 */
export function renderCanvas2D(host: ThemeSliderWebGL): void {
  paintThemeSlider2D(host.ctx, {
    width: host.width,
    height: host.height,
    currentP: host.currentP,
    knobX: host.knobX,
    startTime: host.startTime,
  })
}
