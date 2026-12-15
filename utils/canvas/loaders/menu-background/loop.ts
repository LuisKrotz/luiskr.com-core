/**
 * @file menu-background-loop.ts — render loop for the menu background:
 * the timed reveal ease (easeOutQuint open / easeInOutQuart close),
 * viewport-resize buffer sync, the rAF loop, and the per-frame draw
 * (uniform updates + the theme-flip resample).
 */

import { MEDIA_QUERIES } from '@core/tokens/primitives.js'
import { STATE_CLASSES } from '@core/tokens/classes/state.js'
import { TYPE_STRINGS } from '@core/tokens/strings/types.js'
import { QUAD_STRIP } from '@core/tokens/motion/gpu.js'
import { FRAME_BUDGET } from '@core/tokens/motion/frame-budget.js'
import store from '@core/store.js'
import { framePool } from '../../../motion/frame.js'
import type { MenuBackgroundWebGL } from '../menu-background-webgl.js'

/** Reveal durations: slow bloom on open, quicker dissolve on close. */
const REVEAL_OPEN_MS = 2600
const REVEAL_CLOSE_MS = 1100

/**
 * Line alpha per theme — the field is a background texture, not content:
 * dark mode keeps a touch more since white hairlines on black blend
 * harder than deep blue on foam. The light-theme wash carries saturated
 * paper lobes now, so the threads need ~3.2× ink to stay visible
 * through the colour variation behind them.
 */
const ALPHA_DARK = 0.1
const ALPHA_LIGHT = 0.32

/**
 * Begins the render loop on menu open: resamples theme inks, sizes the
 * buffer, attaches the ResizeObserver, and either starts RAF or — under
 * reduced motion — draws one fully-revealed static frame.
 */
export function start(host: MenuBackgroundWebGL): void {
  if (host.isActive || !host.useWebGL) return

  host.isActive = true

  host._lastFrame = performance.now()

  host._animateReveal(1, REVEAL_OPEN_MS)

  host._sampleTheme()

  host._handleResize()

  if (typeof ResizeObserver !== TYPE_STRINGS.UNDEFINED) {
    // Defer the resize write to rAF — a canvas resize inside the
    // notification turn re-fires the observer on the same frame
    // (WebKit "ResizeObserver loop completed" error).
    let raf = 0

    host._ro = new ResizeObserver(() => {
      if (raf) return

      raf = requestAnimationFrame(() => {
        raf = 0

        host._handleResize()
      })
    })

    host._ro.observe(host.canvas.parentElement || host.canvas)
  }

  const reduced =
    document.documentElement.classList.contains(STATE_CLASSES.REDUCED_MOTION) ||
    (window.matchMedia && window.matchMedia(MEDIA_QUERIES.PREFERS_REDUCED_MOTION).matches)

  if (reduced) {
    host._reveal = 1

    host._renderFrame(0)

    return
  }

  host._loop()
}

/**
 * Eases the reveal back to 0 — used when the menu closes so the field
 * dissolves instead of cutting out. Rendering continues until stop()
 * lets the dissolve finish before the GPU goes idle.
 */
export function release(host: MenuBackgroundWebGL): void {
  host._animateReveal(0, REVEAL_CLOSE_MS)
}

/**
 * Starts (or restarts mid-flight) a timed reveal ease. Capturing the
 * current value as `_revealFrom` means an open→close→open sequence
 * reverses from wherever the field is, with no jump.
 */
export function animateReveal(host: MenuBackgroundWebGL, target: number, dur: number): void {
  host._revealFrom = host._reveal
  host._revealTarget = target
  host._revealT0 = performance.now()
  host._revealDur = dur
}

/**
 * Advances the reveal ease to the current timestamp. easeOutQuint
 * (1-(1-p)^5) opens: a fast bloom that settles gently; easeInOutQuart
 * closes: symmetric gather-and-vanish.
 */
export function tickReveal(host: MenuBackgroundWebGL, now: number): void {
  if (host._revealDur <= 0) {
    host._reveal = host._revealTarget
    return
  }

  const p = Math.min(Math.max((now - host._revealT0) / host._revealDur, 0), 1)

  const e =
    host._revealTarget === 1
      ? 1 - Math.pow(1 - p, 5)
      : p < 0.5
        ? 8 * p * p * p * p
        : 1 - Math.pow(-2 * p + 2, 4) / 2

  host._reveal = host._revealFrom + (host._revealTarget - host._revealFrom) * e

  if (p >= 1) host._revealDur = 0
}

/** Stops the rAF loop + the resize observer. */
export function stop(host: MenuBackgroundWebGL): void {
  host.isActive = false

  if (host.animId) {
    framePool.cancel(host.animId)

    host.animId = null
  }

  if (host._ro) {
    host._ro.disconnect()

    host._ro = null
  }
}

/** Syncs buffer size + u_res uniform with the viewport. */
export function handleResize(host: MenuBackgroundWebGL): void {
  const parent = host.canvas.parentElement || host.canvas

  const rect = parent.getBoundingClientRect()

  // Supersample ×2 past DPR: the buffer renders ~4× the displayed pixels
  // and the browser's CSS downsample provides heavy AA on top of the
  // shader's analytic line AA. The 2560 cap keeps the backing store at
  // ≤26MB — the old 3072 cap (37MB) was the OOM/context-loss vector on
  // constrained GPUs. A zero-size parent (menu opened before layout)
  // falls back to the viewport so the field never draws into a
  // degenerate 0×0 buffer.
  const dpr = Math.min(window.devicePixelRatio || 1, 2)

  const w = rect.width > 0 ? rect.width : window.innerWidth
  const h = rect.height > 0 ? rect.height : window.innerHeight

  host.width = Math.min(Math.round(w * dpr), 1920)

  host.height = Math.min(Math.round(h * dpr), 1920)

  host.canvas.width = host.width

  host.canvas.height = host.height

  if (host._wasm) {
    // `res` = CSS px (the shader's design domain), `rect` = canvas
    // bitmap px (the frag→uv divisor — supersampled + capped).
    host._wasm.widget.set_size(w, h)

    host._wasm.widget.resize(host.width, host.height)
  }

  if (host.gl) {
    host.gl.viewport(0, 0, host.width, host.height)
  }
}

/** rAF callback — draws the animated contour field each frame. */
export function loop(host: MenuBackgroundWebGL): void {
  if (!host.isActive || !(host.gl || host._wasm) || !host.useWebGL) return

  host.animId = framePool.request(host._frameTick)

  if (
    store.getters.getPreferencesOpen() ||
    store.getters.getLangDialogOpen() ||
    store.getters.getSearchModalOpen()
  ) {
    return
  }

  const now = performance.now()

  if (
    host._revealDur <= 0 &&
    host._lastPaint &&
    now - host._lastPaint < FRAME_BUDGET.AMBIENT_CANVAS_MS
  ) {
    return
  }

  host._lastPaint = now

  host._renderFrame()
}

/** Renders the noise field; a fixed staticTime renders one settled frame. */
export function renderFrame(host: MenuBackgroundWebGL, staticTime?: number | null): void {
  const gl = host.gl

  if (!gl && !host._wasm) return

  const now = performance.now()

  // Frame-time delta, clamped at 50ms — a backgrounded tab returns with
  // a huge dt that would snap the reveal instead of easing it.
  const dt = Math.min((now - host._lastFrame) / 1000, 0.05)

  host._lastFrame = now

  // Field time accumulates by dt so reopening the menu continues the
  // drift from where it dissolved instead of jumping to t=0.
  host._elapsed += dt

  const t = staticTime ?? host._elapsed

  host._tickReveal(now)

  const isDark = document.documentElement.classList.contains(STATE_CLASSES.DARK_MODE)

  if (isDark !== host._darkAtStart) {
    host._sampleTheme()
  }

  if (host._wasm) {
    // Per-widget artifact: reveal ease + both inks + theme alpha land
    // in one set_state; frame(dt) draws the field (dt=0 for the
    // reduced-motion static frame so the crate's clock stays put).
    const w = host._wasm.widget as {
      set_state?: (
        reveal: number,
        r1: number,
        g1: number,
        b1: number,
        alpha: number,
        r2: number,
        g2: number,
        b2: number
      ) => void
    }

    w.set_state?.(
      host._reveal,
      host._color[0],
      host._color[1],
      host._color[2],
      isDark ? ALPHA_DARK : ALPHA_LIGHT,
      host._color2[0],
      host._color2[1],
      host._color2[2]
    )

    host._wasm.widget.frame(staticTime != null ? 0 : dt)

    return
  }

  // Reaching here means `host._wasm` was null, so the top `!gl && !_wasm`
  // guard already proved gl — the cast replaces a dead `if (!gl) return`
  // whose arm could never be exercised.
  const g = gl as WebGLRenderingContext

  g.clearColor(0, 0, 0, 0)

  g.clear(g.COLOR_BUFFER_BIT)

  g.useProgram(host.program)

  g.uniform1f(host.uTime, t)

  g.uniform2f(host.uResolution, host.width, host.height)

  g.uniform3f(host.uColor, host._color[0], host._color[1], host._color[2])

  g.uniform3f(host.uColor2, host._color2[0], host._color2[1], host._color2[2])

  g.uniform1f(host.uReveal, host._reveal)

  g.uniform1f(host.uAlpha, isDark ? ALPHA_DARK : ALPHA_LIGHT)

  g.drawArrays(g.TRIANGLE_STRIP, 0, QUAD_STRIP.VERTEX_COUNT)
}
