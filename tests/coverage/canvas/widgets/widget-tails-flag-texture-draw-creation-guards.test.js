/**
 * @file widget-tails-flag-texture-draw-creation-guards.test.js
 * @description Split from widget-tails.test.js — covers the "flag texture/draw — creation guards" describe.
 */
import { describe, test, expect, jest } from '@jest/globals'
import { flagTexture } from '@core/utils/canvas/widgets/flag/texture.js'
import { drawFlag } from '@core/utils/canvas/widgets/flag/draw.js'
import { FlagRenderer } from '@core/utils/canvas/widgets/flag/renderer.js'
import { FRAME_BUDGET } from '@core/tokens/motion/frame-budget.js'
import { createMockGL } from '@tests/fixtures/mock-webgl.js'
import { LOCALES } from '@core/constants.js'
import { HTML_TAGS } from '@core/tokens/elements/html.js'
import { TYPE_STRINGS } from '@core/tokens/strings/types.js'
import { WEBGL_STRINGS } from '@core/tokens/strings/webgl.js'

/** Bare canvas — the texture-creation guards only need the handle. */
const makeCanvas = () => document.createElement(HTML_TAGS.CANVAS)

/** Lang-row factory — code + one or two country variants per row. */
const lang = (code, cc, cc2 = null) => ({ code, cc, cc2 })

// GL stub whose program creation fails — drives the `if (!built)` fallback arm.
const _makeProgramFailGL = () =>
  new Proxy(
    {},
    {
      get(_t, p) {
        if (p === 'createShader' || p === 'createBuffer') return () => ({})
        if (p === 'createProgram') return () => null
        if (p === 'getShaderParameter') return () => true
        if (p === 'getError') return () => 0
        if (p === 'getProgramParameter') return () => false
        if (p === 'getProgramInfoLog' || p === 'getShaderInfoLog') return () => 'fail'
        if (typeof p === TYPE_STRINGS.STRING && p === p.toUpperCase()) return 1
        return () => undefined
      },
      set: () => true,
    }
  )

describe('flag texture/draw — creation guards', () => {
  test('flagTexture returns null when gl.createTexture yields nothing', () => {
    const gl = new Proxy(
      {},
      {
        get(_t, p) {
          if (p === 'createTexture') return () => null
          if (typeof p === TYPE_STRINGS.STRING && p === p.toUpperCase()) return 1
          return () => undefined
        },
        set: () => true,
      }
    )

    const img = { complete: true, naturalWidth: 4 }
    const r = {
      gl,
      textures: new Map(),
      images: new Map([['us', img]]),
      bitmaps: new Map(),
    }

    // flagTexture draws the flag into an internal pot canvas — stub the
    // prototype 2D context so the pipeline reaches gl.createTexture itself.
    const proto = window.HTMLCanvasElement.prototype
    const orig = proto.getContext

    proto.getContext = function (type) {
      return String(type) === WEBGL_STRINGS.CONTEXT_2D
        ? { drawImage: () => {} }
        : orig.call(this, type)
    }

    try {
      expect(flagTexture(r, 'us')).toBeNull()
    } finally {
      proto.getContext = orig
    }
  })

  test('drawFlag returns false when the 2D sink ctx is missing', () => {
    const r = new FlagRenderer()

    r._initProgram(createMockGL())

    const gl = createMockGL()

    gl.createTexture = () => ({})
    r.gl = gl

    const img = { complete: true, naturalWidth: 4 }

    r.images.set('us', img)

    const flag = {
      lang: lang(LOCALES.EN, 'us'),
      canvas: makeCanvas(),
      ctx: null,
      _splitPoint: () => 0.5,
    }

    expect(drawFlag(r, flag, 1)).toBe(false)
  })

  test('drawFlag enforces per-tick upload budget, grow-only sharedCanvas, and blits into flag.ctx', () => {
    const r = new FlagRenderer()
    const gl = createMockGL()

    r._initProgram(gl)
    r.gl = gl
    r.canvas = makeCanvas()

    // Cold texture returns null when budget is exhausted for tick, or when
    // cc2 exceeds remaining budget.
    r.textures.clear()
    r.texture = jest.fn((cc) => (cc === 'us' || cc === 'gb' ? { id: cc } : null))

    const nowSpy = jest.spyOn(performance, 'now').mockReturnValue(800)

    const makeFlag = (cc, cc2 = null, w = 80, h = 40) => {
      const canvas = makeCanvas()

      canvas.width = w
      canvas.height = h

      return {
        lang: lang(LOCALES.EN, cc, cc2),
        canvas,
        ctx: { clearRect: jest.fn(), drawImage: jest.fn() },
        hoverLevel: 0,
        _getAnimType: () => 0,
        _splitPoint: () => 0.5,
      }
    }

    // Exhaust upload budget on tick 100 (2 uploads allowed).
    expect(r.canUpload(100)).toBe(true)
    r.noteUpload()
    expect(r.canUpload(100)).toBe(true)
    r.noteUpload()
    expect(r.canUpload(100)).toBe(false)

    // Missing cc when budget exhausted → returns false without calling texture().
    expect(drawFlag(r, makeFlag('de'), 1)).toBe(false)
    expect(r.texture).not.toHaveBeenCalled()

    // Cached cc hits textures.get fast-path even if budget is exhausted; missing cc2 still stops.
    r.textures.set('us', { id: 'us' })
    expect(drawFlag(r, makeFlag('us', 'gb'), 1)).toBe(false)

    // Advance tick so budget resets, upload fails → noteUpload not called, returns false.
    nowSpy.mockReturnValue(816)
    const missingFlag = makeFlag('fr')

    expect(drawFlag(r, missingFlag, 1)).toBe(false)

    // Cached cc + grow-only sharedCanvas branches: start 0x0 -> grow W & H (80x40),
    // then narrower & taller (60x60), then smaller (40x30) keeps max dims 80x60.
    r.canvas.width = 0
    r.canvas.height = 0
    r.textures.set('gb', { id: 'gb' })

    const dualFlag = makeFlag('us', 'gb', 80, 40)

    expect(drawFlag(r, dualFlag, 1)).toBe(true)
    expect(r.canvas.width).toBe(80)
    expect(r.canvas.height).toBe(40)
    expect(dualFlag.ctx.drawImage).toHaveBeenCalledWith(r.canvas, 0, 0, 80, 40, 0, 0, 80, 40)

    const tallerFlag = makeFlag('us', null, 60, 60)

    expect(drawFlag(r, tallerFlag, 1)).toBe(true)
    expect(r.canvas.width).toBe(80)
    expect(r.canvas.height).toBe(60)

    const smallerFlag = makeFlag('us', null, 40, 30)

    expect(drawFlag(r, smallerFlag, 1)).toBe(true)
    expect(r.canvas.width).toBe(80)
    expect(r.canvas.height).toBe(60)

    // Missing ctx post-draw returns false via FlagRenderer.draw delegate.
    const nullCtxFlag = makeFlag('us', null, 40, 30)

    nullCtxFlag.ctx = null
    expect(r.draw(nullCtxFlag, 1)).toBe(false)

    // Real FlagRenderer.texture() upload inside budget increments _uploadsInTick.
    r.textures.clear()
    delete r.texture
    r.images.set('es', { complete: true, naturalWidth: 4 })
    nowSpy.mockReturnValue(832)

    const proto = window.HTMLCanvasElement.prototype
    const orig = proto.getContext

    proto.getContext = function (type) {
      return String(type) === WEBGL_STRINGS.CONTEXT_2D
        ? { drawImage: () => {} }
        : orig.call(this, type)
    }

    try {
      expect(drawFlag(r, makeFlag('es'), 1)).toBe(true)
      expect(r._uploadsInTick).toBeLessThanOrEqual(FRAME_BUDGET.FLAG_UPLOADS_PER_FRAME)
    } finally {
      proto.getContext = orig
      nowSpy.mockRestore()
    }
  })
})
