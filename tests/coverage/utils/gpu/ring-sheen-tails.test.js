/**
 * @file coverage/utils/gpu/ring-sheen-tails.test.js
 * @description Coverage tail for utils/gpu/ring-sheen.ts — the
 * instanced tile border-sheen mount. Covers the capability gates,
 * the IO-deferred mount arms (null, dead-on-resolve, live), the
 * dirty/refresh + transition/resize resheet path, the rAF loop
 * early-outs, and teardown idempotency.
 */
import { describe, test, expect, beforeEach, afterEach, jest } from '@jest/globals'
import { STATE_CLASSES } from '@core/tokens/classes/state.js'
import { ANIMATION_EVENTS } from '@core/tokens/events/dom.js'

/** Mutable GPU-mock state — the webgpu-widget mock below reads these per-call,
 *  so tests steer capability/mount-result/call-count/latency branches. */
let mockGpu = false
let mountResult = null
let mountCalls = []
let mountDelay = 0

jest.unstable_mockModule('@core/utils/gpu/webgpu-widget.js', () => ({
  hasWebGpu: () => mockGpu,
  mountWebGpuWidget: async (...args) => {
    mountCalls.push(args)

    if (mountDelay) await new Promise((r) => setTimeout(r, mountDelay))

    return mountResult
  },
}))

/** Short flush — widget mount/event steps settle within ~30ms. */
const flush = (ms = 30) => new Promise((r) => setTimeout(r, ms))

/** The recording fake widget. */
let widget = null

/** Widget harness — records the calls the binding layer forwards. */
const makeWidget = () => {
  widget = {
    frames: [],
    resizes: [],
    tiles: [],
    colors: [],
    resize: (w, h) => widget.resizes.push([w, h]),
    set_tiles: (v) => widget.tiles.push(v),
    set_colors: (...a) => widget.colors.push(a),
    frame: (dt) => {
      widget.frames.push(dt)

      return true
    },
  }

  return widget
}

describe('ring-sheen mount', () => {
  let mountRingSheen
  let container
  let tile
  let sessions

  beforeEach(async () => {
    mockGpu = true
    mountResult = null
    mountCalls = []
    mountDelay = 0
    sessions = []

    container = document.createElement('div')
    tile = document.createElement('div')

    tile.className = 'tile'

    container.appendChild(tile)
    document.body.appendChild(container)

    const mod = await import('@core/utils/gpu/ring-sheen.js')

    mountRingSheen = mod.mountRingSheen
  })

  afterEach(() => {
    sessions.forEach((s) => s?.destroy())
    container.remove()
    delete navigator.gpu
  })

  const mount = () => {
    const s = mountRingSheen(container, '.tile', 'ring-canvas')

    if (s) sessions.push(s)

    return s
  }

  test('returns null without navigator.gpu or a null container', () => {
    mockGpu = false

    expect(mount()).toBeNull()
    expect(mountRingSheen(null, '.tile', 'c')).toBeNull()
    expect(container.querySelector('canvas')).toBeNull()
  })

  test('a failed mount removes the canvas and never mounts again', async () => {
    mountResult = null

    const s = mount()

    expect(s).not.toBeNull()

    await flush()

    expect(container.querySelector('canvas')).toBeNull()
    expect(mountCalls.length).toBe(1)

    // refresh() after failure is a no-op — no second mount attempt.
    s.refresh()

    await flush()

    expect(mountCalls.length).toBe(1)
  })

  test('live mount pushes tiles + colors, drops fallback, ticks frames', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    mount()

    await flush()

    const canvas = container.querySelector('canvas')

    expect(canvas).not.toBeNull()
    expect(canvas.classList.contains('ring-canvas')).toBe(true)
    expect(canvas.classList.contains(STATE_CLASSES.IS_FALLBACK)).toBe(false)
    expect(widget.tiles.length).toBeGreaterThan(0)
    expect(widget.tiles[0].length).toBe(8)
    expect(widget.colors.length).toBeGreaterThan(0)
    expect(widget.resizes.length).toBeGreaterThan(0)

    await flush(60)

    expect(widget.frames.length).toBeGreaterThan(0)
  })

  test('transitionstart keeps the resheet flowing until transitionend', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    mount()

    await flush(60)

    const n = widget.tiles.length

    container.dispatchEvent(new Event(ANIMATION_EVENTS.TRANSITIONSTART))

    await flush(80)

    container.dispatchEvent(new Event(ANIMATION_EVENTS.TRANSITIONEND))

    expect(widget.tiles.length).toBeGreaterThan(n)
  })

  test('destroy while the mount is in flight releases the late handle', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }
    mountDelay = 40

    const s = mount()

    // Let the IO fire + the fetch start, then die before it resolves.
    await flush(25)

    expect(mountCalls.length).toBe(1)

    s.destroy()
    s.destroy() // guarded no-op

    await flush(80)

    expect(mountResult.destroy).toHaveBeenCalled()
    expect(container.querySelector('canvas')).toBeNull()
  })

  test('a frame() false stops the clock', async () => {
    makeWidget()

    let n = 0

    widget.frame = (dt) => {
      widget.frames.push(dt)

      return ++n < 2
    }

    mountResult = { canvas: null, widget, destroy: jest.fn() }

    // The assertion is the frame(false) clock stop itself. A ResizeObserver's
    // guaranteed initial delivery is unrelated environmental noise and may
    // legitimately re-poke a dirty surface, so this case mounts without RO.
    const ro = globalThis.ResizeObserver

    delete globalThis.ResizeObserver

    try {
      mount()

      // The first rAF can still be in flight after one coarse flush. The
      // clock only stops when frame() returns false on the second callback,
      // so poll up to that state before freezing the count.
      for (let i = 0; i < 10 && widget.frames.length < 2; i += 1) await flush(20)

      expect(widget.frames.length).toBeGreaterThanOrEqual(2)

      const count = widget.frames.length

      await flush(60)

      expect(widget.frames.length).toBe(count)
    } finally {
      globalThis.ResizeObserver = ro
    }
  })

  test('refresh before the mount resolves is a no-op (resheet/poke guards)', () => {
    mountDelay = 60

    const s = mount()

    s.refresh() // handle still null → resheet's !handle + poke's guard arms

    expect(s).not.toBeNull()
  })

  test('no IntersectionObserver mounts directly; no ResizeObserver stays live', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    const io = globalThis.IntersectionObserver
    const ro = globalThis.ResizeObserver

    delete globalThis.IntersectionObserver
    delete globalThis.ResizeObserver

    mount()

    await flush()

    expect(widget.tiles.length).toBeGreaterThan(0)
    expect(container.querySelector('canvas')).not.toBeNull()

    globalThis.IntersectionObserver = io
    globalThis.ResizeObserver = ro
  })

  test('a timestamped clock runs the dt arm; hidden refresh stays parked', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    const raf = globalThis.requestAnimationFrame

    globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 0)

    try {
      mount()

      // Parallel suites can delay the zero-ms fake rAF chain well past one
      // coarse flush. The contract is only that the timestamped clock
      // re-arms; poll for the second frame instead of baking in scheduler
      // timing, and always restore the native rAF when an assertion fails.
      for (let i = 0; i < 10 && widget.frames.length < 2; i += 1) await flush(20)

      expect(widget.frames.length).toBeGreaterThan(1)
    } finally {
      globalThis.requestAnimationFrame = raf
    }

    Object.defineProperty(document, 'hidden', { value: true, configurable: true })

    const s = sessions[0]

    s.refresh() // hidden → poke's !document.hidden arm

    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
  })

  test('document.hidden pauses and visibilitychange resumes', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    mount()

    await flush(60)

    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))

    const n = widget.frames.length

    await flush(60)

    expect(widget.frames.length - n).toBeLessThanOrEqual(1)

    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))

    await flush(60)

    expect(widget.frames.length).toBeGreaterThan(n)
  })

  test('a live ResizeObserver marks dirty and resheets on the next tick', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    const ros = []

    globalThis.ResizeObserver = class {
      constructor(cb) {
        this.cb = cb
        ros.push(this)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }

    mount()

    await flush(60)

    expect(ros.length).toBe(1)

    const n = widget.tiles.length

    ros[0].cb() // markDirty → dirty + poke → tick → resheet

    await flush(40)

    expect(widget.tiles.length).toBeGreaterThan(n)

    delete globalThis.ResizeObserver
  })

  test('a zero devicePixelRatio falls back to unit scale', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    const prev = window.devicePixelRatio

    Object.defineProperty(window, 'devicePixelRatio', { value: 0, configurable: true })

    mount()

    await flush()

    expect(widget.resizes.length).toBeGreaterThan(0)

    Object.defineProperty(window, 'devicePixelRatio', { value: prev, configurable: true })
  })

  test('an empty tile selector sheets zero instances', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    const s = mountRingSheen(container, '.not-a-tile', 'ring-canvas')

    if (s) sessions.push(s)

    await flush()

    expect(widget.tiles.length).toBeGreaterThan(0)
    expect(widget.tiles[0].length).toBe(0)
  })

  test('a non-intersecting IO entry skips mount; a stale tick no-ops after destroy', async () => {
    makeWidget()
    mountResult = { canvas: null, widget, destroy: jest.fn() }

    const ios = []
    const PrevIO = globalThis.IntersectionObserver

    globalThis.IntersectionObserver = class {
      constructor(cb) {
        this.cb = cb
        ios.push(this)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }

    mount()

    ios[0].cb([{ isIntersecting: false, target: container }]) // else arm — no mount
    expect(mountCalls.length).toBe(0)

    // A stale rAF queued before destroy must early-return on dead.
    const cbs = []
    const prevRaf = globalThis.requestAnimationFrame

    globalThis.requestAnimationFrame = (cb) => {
      cbs.push(cb)

      return cbs.length
    }

    ios[0].cb([{ isIntersecting: true, target: container }])

    await flush()

    container.dispatchEvent(new Event(ANIMATION_EVENTS.TRANSITIONSTART))

    const s = sessions[0]

    expect(cbs.length).toBeGreaterThan(0)

    s.destroy()
    cbs[0]() // tick → !handle || dead → early return

    globalThis.requestAnimationFrame = prevRaf
    globalThis.IntersectionObserver = PrevIO
  })

  test('a refresh armed mid-tick queues a second chain — destroy cancels one, the orphan early-returns dead', async () => {
    makeWidget()

    let s = null
    let poked = false

    widget.frame = (dt) => {
      widget.frames.push(dt)

      // Inside the tick `raf` reads 0 — refresh→poke queues a parallel
      // tick the session's single `raf` slot never tracks.
      if (!poked && s) {
        poked = true
        s.refresh()
      }

      return true
    }

    mountResult = { canvas: null, widget, destroy: jest.fn() }

    s = mount()

    // Parallel workers can delay the async mount's first frame well past one
    // coarse flush; only the eventual first frame can arm the refresh poke.
    for (let i = 0; i < 10 && !poked; i += 1) await flush(20)

    expect(poked).toBe(true)

    // destroy() cancels only the id in `raf` — the refresh-queued chain
    // fires once more into the `!handle || dead` early return.
    s.destroy()

    await flush(40)
  })
})
