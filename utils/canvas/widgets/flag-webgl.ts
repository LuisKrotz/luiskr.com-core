/**
 * @file flag-webgl.js
 * @description WebGL flag renderer for the language dialog: draws each
 * locale's flag as an animated waving shader from a generated SVG texture —
 * including split/hybrid flags (e.g. Galician over Spanish, Talian over
 * Italian-Brazilian) whose halves wave together at the locale's natural
 * aspect ratio. Flags render at their real national aspect. Shares one
 * pooled GL renderer (FlagRenderer) across all instances; CSS/emoji
 * fallback without WebGL.
 */

import { FLAG_CLASSES } from '@core/tokens/classes/flags.js'
import { STATE_CLASSES } from '@core/tokens/classes/state.js'
import { MOUSE_EVENTS, WINDOW_EVENTS } from '@core/tokens/events/dom.js'
import { TYPE_STRINGS } from '@core/tokens/strings/types.js'
import { WEBGL_STRINGS } from '@core/tokens/strings/webgl.js'
import type { LangOption } from '@core/i18n.js'
import { webglPool } from '../webgl-pool.js'
import { framePool } from '../../motion/frame.js'
import { FlagRenderer, flagRenderer } from './flag/renderer.js'
import { displayAspect, getAnimType, resizeToNaturalAspect, splitPoint } from './flag/anim.js'
import { animateFlag, renderFlagWebGL, renderStaticFlag, triggerFlagFallback } from './flag/loop.js'
import { flagUrl } from './flag/texture.js'
import { wasmImageDecoder } from '@core/utils/wasm/wasm-image-decoder.js'
import { FLAG_TEXTURE } from '@core/tokens/media/flag-texture.js'
import { FLAG_DIMENSIONS } from '@core/tokens/media/dimensions.js'
import { FRAME_BUDGET } from '@core/tokens/motion/frame-budget.js'
import { GPU_WIDGET_DRIVE, GPU_WIDGET_KINDS } from '@core/tokens/motion/gpu-widgets.js'
import { hasWebGpu, mountWebGpuWidget } from '../../gpu/webgpu-widget.js'
import type { WidgetHandle } from '../../gpu/webgpu-widget.js'

/** Monotonic phase counter so mounted flags stagger across ambient ticks. */
let _flagSlot = 0

/**
 * WebGL Flag Animator for Language Selection Buttons
 * Each flag has a completely unique animated kinetic effect and wave physics:
 * - EN (0): Star-spangled waving ripple with specular stars sparkle
 * - PT (1): Solar burst pulse radiating from rhombus with Southern Cross constellation twinkle
 * - ES (2): Warm flamenco silk wave with golden crest glow
 * - DE (3): Swiss cross kinetic pulse transitioning into German horizontal ribbon wave
 * - HRK (4): Harmonic dual-wave blending German tricolor and Brazilian tropical pulse
 * - CAS (5): Sol de Mayo radiant solar rays pulsing across Argentine & Uruguayan sky-blue stripes
 * - RIV (6): Border river ripple reflecting the Uruguayan sun into Brazilian green-gold canopy
 * - GN (7): Tricolor horizontal fluid wave with national seal star glow
 * - IT (8): Mediterranean silk flutter with delicate cloth folds
 * - RU (9): Northern lights aurora borealis shimmer waving across the stripes
 * - FR (10): Revolutionary vertical tricolor ripple with satin sheen
 * - TLN (11): Venetian gondola water reflection merging Italian and Brazilian tones
 */
export class FlagWebGL {
  canvas: HTMLCanvasElement
  lang: LangOption
  height: number
  aspect1: number
  aspect2: number
  width: number
  isHovered = false
  hoverLevel = 0
  useWebGL = false
  _paused = false
  animId: number | null = null
  /** Bound per-frame tick — allocated once so the pooled re-arm never allocs. */
  _frameTick = (): void => this.animate()
  startTime: number
  ctx: CanvasRenderingContext2D | null = null
  renderer: FlagRenderer | null = null
  isLoaded = false
  onMouseEnter: (() => void) | undefined
  onMouseLeave: (() => void) | undefined
  boundTarget: HTMLElement | undefined
  /** Live WebGPU wasm handle — the preferred backend when it mounts. */
  _wasm: WidgetHandle | null = null
  /** Latch — a failed wasm mount never retries on this instance. */
  _wasmFailed = false
  /** In-flight mount — restore() must not double-mount on re-entry. */
  _wasmPending = false
  /** Last wasm-painted t — frame(dt) consumes deltas, not absolutes. */
  _wasmT = 0
  /** Last painted frame timestamp — drives the ambient repaint cap. */
  _lastPaint = 0
  /** Stagger slot within FLAG_STAGGER_SLOTS — spreads idle repaints across frames. */
  _staggerSlot = _flagSlot++ % FRAME_BUDGET.FLAG_STAGGER_SLOTS

  constructor(canvas: HTMLCanvasElement, langOption: LangOption) {
    this.canvas = canvas

    this.lang = langOption

    const rect = canvas.getBoundingClientRect?.()

    const isSmall =
      (rect && rect.height > 0 && rect.height < FLAG_DIMENSIONS.FLAG_SMALL_THRESHOLD) ||
      canvas.classList?.contains(FLAG_CLASSES.FLAG_CANVAS_NAV)

    this.height = isSmall ? FLAG_DIMENSIONS.FLAG_NAV_HEIGHT : FLAG_DIMENSIONS.FLAG_DIALOG_HEIGHT

    // Natural aspect ratios of the source flags (w / h). Until the SVGs are
    // decoded we assume the common 3:2 so the canvas has a sane first size.
    this.aspect1 = FLAG_DIMENSIONS.FLAG_DEFAULT_ASPECT

    this.aspect2 = FLAG_DIMENSIONS.FLAG_DEFAULT_ASPECT

    this.width = Math.round(this.height * this._displayAspect())

    this.isHovered = false

    this.hoverLevel = 0.0

    this.useWebGL = false

    this.animId = null

    this.startTime = performance.now()

    this.ctx = null

    this.renderer = null

    this.isLoaded = false

    this.init()
  }

  /**
   * Display aspect of the whole canvas. A split flag shows the left half of
   * the first flag and the right half of the second, each at natural scale,
   * so its width is the mean of both natural widths.
   */
  /** Natural aspect ratio the flag should display at (from its source SVG). */
  _displayAspect() {
    return displayAspect(this)
  }

  /**
   * Normalized 0–1 x where a hybrid flag's two halves meet: the first
   * flag's share of the combined aspect widths (aspect1/(aspect1+aspect2))
   * so each half keeps its natural proportions instead of stretching 50/50.
   * @returns {number}
   */
  _splitPoint() {
    return splitPoint(this)
  }

  /** Sizes the canvas to the flag's natural aspect ratio. */

  _resizeToNaturalAspect() {
    resizeToNaturalAspect(this)
  }

  /** Picks the shader's animation mode (wave / gentle ripple / static). */

  _getAnimType() {
    return getAnimType(this)
  }

  /** Boot sequence: wasm mount → GL init → event binding → render start; fully degrades to the fallback path. */

  init() {
    if (!this.canvas || typeof this.canvas.getContext !== TYPE_STRINGS.FUNCTION) {
      this._triggerFallback()

      return
    }

    // Born fallback — the DOM's SVG imgs keep the tile painted through
    // every init window (the wasm mount + texture-decode stall takes
    // seconds); the first real frame clears the stamp and swaps the
    // live canvas in.
    this.canvas.classList.add(STATE_CLASSES.IS_FALLBACK)

    // WebGPU available → try the per-flag wasm artifact first; the
    // canvas must not get a 2D context while the mount is in flight.
    if (hasWebGpu() && !this._wasmFailed) {
      this._tryWasm()
      return
    }

    this.init2d()
  }

  /**
   * Attempts the WebGPU wasm flag (~52KB artifact, own GPUDevice).
   * MANUAL drive: this class keeps its own loop + hover easing, so the
   * bridge only initializes the surface. On failure the shared-
   * renderer 2D path runs exactly as before.
   */
  _tryWasm() {
    if (this._wasmPending || this._wasm) return

    this._wasmPending = true

    const canvas = this.canvas

    void mountWebGpuWidget(GPU_WIDGET_KINDS.FLAG, canvas, undefined, {
      drive: GPU_WIDGET_DRIVE.MANUAL,
    }).then((handle) => {
      this._wasmPending = false

      if (!handle || this.canvas !== canvas) {
        this._wasmFailed = true

        if (this.canvas === canvas) this.init2d()

        return
      }

      if (this._paused) {
        handle.destroy()

        return
      }

      this._wasm = handle

      this.useWebGL = true

      this._resizeToNaturalAspect()

      this.loadWasmImages()

      this.bindEvents()

      webglPool.register(this.canvas, this)

      this.animate()
    })
  }

  /**
   * Decodes the locale's flag SVG(s) through the wasm image-decoder
   * worker and uploads them as textures — the GPU→GPU bitmap path
   * never round-trips pixels through the main thread. Unsplit locales
   * bind the same bitmap twice (the shader's cheapest no-op).
   */
  loadWasmImages(): void {
    if (!this._wasm) return

    const codes = [this.lang.cc, this.lang.cc2].filter((cc): cc is string => Boolean(cc))

    const w = this._wasm.widget as {
      upload_textures?: (a: ImageBitmap, b: ImageBitmap) => void
    }

    void Promise.all(
      codes.map((cc) =>
        wasmImageDecoder
          .decodeImageWASM(flagUrl(cc), FLAG_TEXTURE.WIDTH, FLAG_TEXTURE.HEIGHT)
          .catch(() => null)
      )
    ).then((bitmaps) => {
      if (!this._wasm || this._paused) return

      const a = bitmaps[0]

      if (!a) {
        // Decode failed — the 2D shared renderer still has the <img> path.
        this._wasmFailed = true

        this._wasm.destroy()

        this._wasm = null

        this.init2d()

        return
      }

      const b = bitmaps[1] || a

      w.upload_textures?.(a, b)

      this.aspect1 = a.width / a.height

      if (bitmaps[1]) this.aspect2 = bitmaps[1].width / bitmaps[1].height

      this._resizeToNaturalAspect()

      this.isLoaded = true

      if (!this.animId) this._renderStatic()
    })
  }

  /**
   * The shared-renderer 2D boot — ran directly on no-WebGPU browsers
   * and after a wasm mount failure.
   */
  init2d() {
    if (!this.canvas) {
      this._triggerFallback()

      return
    }

    this.renderer = flagRenderer.acquire()

    this.ctx = this.renderer ? this.canvas.getContext(WEBGL_STRINGS.CONTEXT_2D) : null

    if (!this.renderer || !this.ctx) {
      this._triggerFallback()

      return
    }

    this.useWebGL = true

    this._resizeToNaturalAspect()

    this.loadImages()

    this.bindEvents()

    // Offscreen flags release their shared-renderer ref and stop drawing;
    // restore() re-acquires the context on re-entry.
    webglPool.register(this.canvas, this)

    this.animate()
  }

  /**
   * webglPool hook — offscreen: stops the loop and releases the shared
   * renderer reference so the pooled GL context can be disposed once
   * every flag is out of view (or destroyed).
   */
  purge() {
    this._paused = true

    if (this.animId) {
      framePool.cancel(this.animId)

      this.animId = null
    }

    if (this.renderer) {
      flagRenderer.release()

      this.renderer = null
    }

    if (this._wasm) {
      this._wasm.destroy()

      this._wasm = null
    }
  }

  /** Re-acquires the shared renderer and resumes the wave loop after a purge. */
  restore() {
    if (!this._paused) return

    this._paused = false

    if (!this.useWebGL) return

    if (!this.renderer && !this._wasm && hasWebGpu() && !this._wasmFailed) {
      // A purged wasm flag re-mounts the artifact (module fetch is
      // browser-cached — this is a re-init, not a re-fetch).
      this._tryWasm()

      return
    }

    if (!this.renderer && !this._wasm) {
      this.renderer = flagRenderer.acquire()

      if (!this.renderer) {
        this._triggerFallback()

        return
      }
    }

    if (!this.animId) this.animate()
  }

  /** Switches to the non-WebGL path (CSS class on the host / Canvas2D) — used on context loss or init failure. */

  _triggerFallback() {
    triggerFlagFallback(this)
  }

  /** Loads the flag's SVG source(s) into the texture cache. */

  loadImages(): void {
    const renderer = this.renderer

    if (!renderer) return

    const codes = [this.lang.cc, this.lang.cc2].filter((cc): cc is string => Boolean(cc))

    const imgs = codes.map((cc) => renderer.image(cc))

    const check = () => {
      if (!imgs.every((img) => img.complete && img.naturalWidth)) return

      this.aspect1 = imgs[0].naturalWidth / imgs[0].naturalHeight

      if (imgs[1]) this.aspect2 = imgs[1].naturalWidth / imgs[1].naturalHeight

      this._resizeToNaturalAspect()

      this.isLoaded = true

      if (!this.animId) this._renderStatic()
    }

    imgs.forEach((img) => {
      if (img.complete && img.naturalWidth) return

      img.addEventListener(WINDOW_EVENTS.LOAD, check, { once: true })

      img.addEventListener(WINDOW_EVENTS.ERROR, () => this._triggerFallback(), { once: true })
    })

    check()
  }

  /** Wires pointer/hover listeners that drive the widget's interactive state. */

  bindEvents() {
    // Latch — purge()/restore() keep listeners attached, so a wasm
    // re-mount must not bind a second pair on top of the live one.
    if (this.boundTarget) return

    this.onMouseEnter = () => {
      this.setHover(true)
    }

    this.onMouseLeave = () => {
      this.setHover(false)
    }

    const target = this.canvas.parentElement || this.canvas

    this.boundTarget = target

    target.addEventListener(MOUSE_EVENTS.MOUSEENTER, this.onMouseEnter)

    target.addEventListener(MOUSE_EVENTS.MOUSELEAVE, this.onMouseLeave)
  }

  /** Updates hover state — the shader renders the hover accent when true. */

  setHover(hovered: boolean): void {
    this.isHovered = Boolean(hovered)
  }

  /**
   * Called when the reduced-motion preference changes.
   * Restarts the animation loop if motion is now allowed,
   * or renders a final static frame when entering reduced mode.
   */
  /** Applies prefers-reduced-motion: swaps the animation loop for one static frame render. */
  setReducedMotion(isReduced: boolean): void {
    if (isReduced) {
      this._renderStatic()
    } else if (!this.animId) {
      this.animate()
    }
  }

  /**
   * Render a single static frame of the flag (no waving).
   * Used when reduced-motion is active so the flag remains visible.
   */
  /** Draws a single settled frame — used under reduced motion or when the loop is stopped. */
  _renderStatic() {
    renderStaticFlag(this)
  }

  /** Starts the requestAnimationFrame render loop (skipped under reduced motion). */

  animate() {
    animateFlag(this)
  }

  /** Per-frame WebGL render: updates time/hover uniforms and draws the quad. */

  _renderWebGL(now: number): void {
    renderFlagWebGL(this, now)
  }

  /** Releases the context, buffers, listeners and rAF handle so the canvas can be GC'd. */

  destroy() {
    webglPool.unregister(this.canvas)

    if (this.animId) {
      framePool.cancel(this.animId)

      this.animId = null
    }

    if (this.boundTarget) {
      if (this.onMouseEnter)
        this.boundTarget.removeEventListener(MOUSE_EVENTS.MOUSEENTER, this.onMouseEnter)

      if (this.onMouseLeave)
        this.boundTarget.removeEventListener(MOUSE_EVENTS.MOUSELEAVE, this.onMouseLeave)
    }

    if (this.renderer) {
      flagRenderer.release()

      this.renderer = null
    }

    if (this._wasm) {
      this._wasm.destroy()

      this._wasm = null
    }

    this.ctx = null
  }
}
