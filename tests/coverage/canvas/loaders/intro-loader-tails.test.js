/**
 * @file intro-loader-tails.test.js
 * @description Split from coverage-tails-2.test.js — covers the "intro-loader tails" describe.
 */
import { jest } from '@jest/globals'
import store from '@core/store.js'

import { IntroLoader } from '@core/utils/canvas/loaders/intro-loader.js'

import { PREF_MUTATIONS, LANG_MUTATIONS } from '@core/tokens/events/mutations.js'
import { CACHE_STORAGE_KEYS } from '@core/tokens/data/storage.js'

/** Generous flush — loader steps settle within a few macrotasks. */
const flush = (ms = 60) => new Promise((r) => setTimeout(r, ms))

describe('intro-loader tails', () => {
  test('skips entirely once shown', () => {
    sessionStorage.setItem('lk_intro_shown', '1')

    const done = jest.fn()
    const loader = new IntroLoader(document.body, done)

    expect(done).toHaveBeenCalled()
    expect(loader.container).toBeNull()

    sessionStorage.removeItem('lk_intro_shown')
  })

  test('reduced motion marks shown and completes', () => {
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, true)

    const done = jest.fn()

    void new IntroLoader(document.body, done)

    expect(done).toHaveBeenCalled()

    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)
  })

  test('adopts the head-script boot stamp as startTime', () => {
    sessionStorage.setItem('lk_intro_shown', '1')

    const stamp = 1234.5

    window[CACHE_STORAGE_KEYS.INTRO_T0] = stamp

    const loader = new IntroLoader(document.body, jest.fn())

    expect(loader.startTime).toBe(stamp)

    delete window[CACHE_STORAGE_KEYS.INTRO_T0]
    sessionStorage.removeItem('lk_intro_shown')
  })

  test('full path builds the overlay and starts animating', async () => {
    sessionStorage.removeItem('lk_intro_shown')
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    const loader = new IntroLoader(document.body, jest.fn())

    expect(loader.container).toBeTruthy()

    await flush(30)

    loader.destroy?.()
    loader.container?.remove()
  })

  test('late boot lifts the veil without adding the hold and fade tail', async () => {
    sessionStorage.removeItem(CACHE_STORAGE_KEYS.INTRO_SHOWN)
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)
    window[CACHE_STORAGE_KEYS.INTRO_T0] = performance.now() - 2000

    const done = jest.fn()
    const loader = new IntroLoader(document.body, done)

    // Poll inside the normal hold+fade tail: skipping the hold after a
    // budget-consuming boot completes in this window, while the normal
    // path cannot.
    for (let i = 0; i < 20 && !done.mock.calls.length; i++) await flush(15)

    expect(done).toHaveBeenCalled()
    expect(loader.container).toBeNull()

    delete window[CACHE_STORAGE_KEYS.INTRO_T0]
    sessionStorage.removeItem(CACHE_STORAGE_KEYS.INTRO_SHOWN)
    loader.container?.remove()
  })

  test('finish() completes even when the container is already detached', async () => {
    sessionStorage.removeItem('lk_intro_shown')
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    const done = jest.fn()
    const loader = new IntroLoader(document.body, done)

    loader.finish()
    loader.container.remove()

    await flush(600)

    expect(done).toHaveBeenCalled()
  })

  test('default root + full animation run appends log lines and finishes', async () => {
    sessionStorage.removeItem('lk_intro_shown')
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    const origRaf = globalThis.requestAnimationFrame

    globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 4)

    const done = jest.fn()
    const loader = new IntroLoader(undefined, done)

    // Poll instead of a fixed wait: under parallel load the setTimeout-RAF
    // ticks fire slower than 4ms, so a hard 1800ms can starve the run.
    for (let i = 0; i < 100 && !done.mock.calls.length; i++) await flush(60)

    globalThis.requestAnimationFrame = origRaf

    expect(done).toHaveBeenCalled()

    loader.container?.remove()
  }, 15000)

  test('init is a no-op without document', () => {
    const saved = globalThis.document

    delete globalThis.document

    try {
      const loader = new IntroLoader(null)

      expect(loader.container).toBeNull()
    } finally {
      globalThis.document = saved
    }
  })

  test('update loop tolerates a null percentEl; finish guards detached container', async () => {
    sessionStorage.removeItem('lk_intro_shown')
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    const loader = new IntroLoader(document.body, jest.fn())

    loader.percentEl = null
    await flush(60)

    loader.container?.remove()
    loader.finish()

    loader.container = null
    loader.finish()
  })

  test('unknown locale falls back to the English loader copy', () => {
    sessionStorage.removeItem('lk_intro_shown')

    store.commit(LANG_MUTATIONS.SET_LANG, 'xx')

    const loader = new IntroLoader(document.body, jest.fn())

    // Unmapped locale → the EN loader node becomes the copy source.
    expect(loader.copy.stages.length).toBeGreaterThan(0)

    store.commit(LANG_MUTATIONS.SET_LANG, 'en')

    loader.destroy()
    loader.container?.remove()
  })

  test('null msgEl + null barEl survive the update loop', async () => {
    sessionStorage.removeItem('lk_intro_shown')
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    const loader = new IntroLoader(document.body, jest.fn())

    loader.msgEl = null
    loader.barEl = null
    await flush(60)

    // Survived — the loop kept ticking without the optional nodes.
    expect(loader.animId).not.toBeNull()

    loader.destroy()
  })

  test('update else arms: null percentEl, child-less barEl, empty stages', async () => {
    sessionStorage.removeItem('lk_intro_shown')
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    const loader = new IntroLoader(document.body, jest.fn())

    loader.percentEl = null

    // barEl present but with no fill child → `?.firstElementChild` misses.
    loader.barEl = document.createElement('div')

    // stages is captured at runAnimation() entry — set it before re-calling.
    loader.copy.stages = []

    // One real framePool pump runs an update tick under these
    // conditions — update() always writes progress first, so even the
    // t=0 frame lands at >= 0.
    loader.progress = -1

    loader.runAnimation()

    await flush(20)

    expect(loader.progress).toBeGreaterThanOrEqual(0)

    await flush(10)

    loader.destroy()

    // Second destroy: animId already nulled + container gone — both
    // destroy() else-arms (no pending rAF, nothing attached to remove).
    loader.destroy()
    loader.container?.remove()
  })
})
