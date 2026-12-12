/**
 * @file genie-tails.test.js
 * @description Split from coverage-tails.test.js — covers the "genie tails" describe.
 */
import { jest } from '@jest/globals'
import store from '@core/store.js'
import { genieEnter, genieLeave } from '@core/utils/motion/genie.js'
import '@core/utils/data/sanitize.js'

import '@website/components/home/ContactSection.js'
import '@website/views/not-found/NotFound.js'
import { MODAL_MUTATIONS, PREF_MUTATIONS } from '@core/tokens/events/mutations.js'
import { HTML_TAGS } from '@core/tokens/elements/html.js'
import { PREF_CLASSES } from '@core/tokens/classes/preferences.js'
import { framePool } from '@core/utils/motion/frame.js'

jest.unstable_mockModule('@core/firebase.js', () => ({
  signInWithGoogle: jest.fn(async () => ({ user: { uid: 'u1' } })),
  onAuthChange: jest.fn(async (cb) => {
    cb(null)
    return () => {}
  }),
  logoutUser: jest.fn(async () => {}),
  fetchFirebaseDb: jest.fn(async () => ({ exists: () => false, val: () => null })),
  getDbInstance: jest.fn(async () => ({})),
}))

describe('genie tails', () => {
  test('genieEnter/Exit return early without the dialog nodes', () => {
    const component = { $: () => null }

    genieEnter(component)
    genieLeave(component, jest.fn())

    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, true)
    genieEnter({ $: (_sel) => document.createElement(HTML_TAGS.DIV) })
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)
  })

  test('genieEnter zooms from the modal origin without reduced motion', () => {
    const backdrop = document.createElement(HTML_TAGS.DIV)
    const dialog = document.createElement(HTML_TAGS.DIV)

    dialog.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 })
    dialog.animate = jest.fn()
    backdrop.animate = jest.fn()

    const component = {
      $: (sel) =>
        sel.includes(PREF_CLASSES.PREF_BACKDROP)
          ? backdrop
          : sel.includes(PREF_CLASSES.PREF_DIALOG)
            ? dialog
            : null,
    }

    store.commit(MODAL_MUTATIONS.SET_MODAL_ORIGIN, { x: 10, y: 20 })
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    genieEnter(component)
    genieLeave(component, jest.fn())
  })

  test('genieEnter removes the enter class after two animation frames', async () => {
    const backdrop = document.createElement(HTML_TAGS.DIV)
    const dialog = document.createElement(HTML_TAGS.DIV)

    dialog.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 })

    const component = {
      $: (sel) =>
        sel.includes(PREF_CLASSES.PREF_BACKDROP)
          ? backdrop
          : sel.includes(PREF_CLASSES.PREF_DIALOG)
            ? dialog
            : null,
    }

    // The pool may still be armed by earlier genieEnter calls — drain it
    // to idle so the next request re-arms through the stub below.
    for (let i = 0; i < 10 && framePool.size(); i++) {
      await new Promise((r) => setTimeout(r, 20))
    }

    const frames = []
    const originalRaf = globalThis.requestAnimationFrame

    // The pool arms the real rAF once — capturing it hands the test the
    // pump itself, so each invocation runs one shared frame drain.
    globalThis.requestAnimationFrame = (cb) => {
      frames.push(cb)

      return frames.length
    }

    store.commit(MODAL_MUTATIONS.SET_MODAL_ORIGIN, { x: 10, y: 20 })
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    genieEnter(component)

    expect(backdrop.classList.contains(PREF_CLASSES.PREF_BACKDROP_ENTER)).toBe(true)
    expect(frames).toHaveLength(1)

    frames.shift()(performance.now())

    expect(backdrop.classList.contains(PREF_CLASSES.PREF_BACKDROP_ENTER)).toBe(true)
    expect(frames).toHaveLength(1)

    frames.shift()(performance.now())

    expect(backdrop.classList.contains(PREF_CLASSES.PREF_BACKDROP_ENTER)).toBe(false)

    globalThis.requestAnimationFrame = originalRaf
  })

  test('genieEnter/Leave honor a custom class contract (search-modal variant)', () => {
    const classes = {
      backdrop: 'fixture-backdrop',
      backdropEnter: 'fixture-backdrop--enter',
      backdropLeave: 'fixture-backdrop--leave',
      dialog: 'fixture-panel',
    }

    const backdrop = document.createElement(HTML_TAGS.DIV)
    const dialog = document.createElement(HTML_TAGS.DIV)

    dialog.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 })

    const component = {
      $: (sel) =>
        sel.includes(classes.backdrop) ? backdrop : sel.includes(classes.dialog) ? dialog : null,
    }

    store.commit(MODAL_MUTATIONS.SET_MODAL_ORIGIN, { x: 10, y: 20 })
    store.commit(PREF_MUTATIONS.SET_REDUCED_MOTION, false)

    genieEnter(component, classes)

    expect(backdrop.classList.contains(classes.backdropEnter)).toBe(true)

    const done = jest.fn()

    genieLeave(component, done, classes)

    expect(backdrop.classList.contains(classes.backdropLeave)).toBe(true)
  })
})
