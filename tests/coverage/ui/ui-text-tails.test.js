/**
 * @file ui-text-tails.test.js
 * @description Split from coverage-tails-4.test.js — covers the "ui-text tails" describe.
 */
import store from '@core/store.js'

import {
  appText,
  componentText,
  indexedText,
  rightsParts,
  rightsText,
  routeSlugs,
  versionStamp,
} from '@core/locale/ui-text.js'

import { TEST_TEXT, TEST_VERSION } from '@tests/fixtures/test-constants.js'
import '@website/components/home/ContactSection.js'
import '@website/views/not-found/NotFound.js'
import { LANG_MUTATIONS } from '@core/tokens/events/mutations.js'
import { CHAR_STRINGS } from '@core/tokens/strings/chars.js'
import { A11Y_UI_KEYS, SECTION_UI_KEYS } from '@core/tokens/data/ui-keys.js'
import { TYPE_STRINGS } from '@core/tokens/strings/types.js'

describe('ui-text tails', () => {
  test('componentText falls through to the fallback snapshot', () => {
    store.commit(LANG_MUTATIONS.SET_COMPONENT_LANG, {})

    expect(componentText(TEST_TEXT.MISSING_KEY)).toBeUndefined()
    expect(
      typeof appText(SECTION_UI_KEYS.TITLE) === TYPE_STRINGS.STRING ||
        appText(TEST_TEXT.MISSING_KEY) === undefined
    ).toBe(true)

    const slugs = routeSlugs({})

    expect(slugs).toBeTruthy()
  })

  test('indexedText substitutes the ordinal into the a11y heading templates', () => {
    store.commit(LANG_MUTATIONS.SET_COMPONENT_LANG, {})

    expect(indexedText(A11Y_UI_KEYS.A11Y_SECTION, 2)).toBe('Section 2')
    expect(indexedText(A11Y_UI_KEYS.A11Y_CAROUSEL, 1)).toBe('Carousel 1')
    expect(indexedText(A11Y_UI_KEYS.A11Y_PARAGRAPH, 4)).toBe('Paragraph 4')

    // Missing-key arm — resolves to the empty string, never undefined.
    expect(indexedText(TEST_TEXT.MISSING_KEY, 1)).toBe(CHAR_STRINGS.EMPTY)
  })

  test('rightsText substitutes the live year into the rights template', () => {
    const text = rightsText()

    expect(text).toContain(`${new Date().getFullYear()} Luis Krötz`)
    expect(text).not.toContain('{year}')
  })

  test('rightsParts segments the © glyph and year for emphasis markup', () => {
    const r = rightsParts()

    expect(`${r.pre}${r.copy}${r.mid}${r.year}${r.post}`).toBe(rightsText())
    expect(r.copy).toBe(CHAR_STRINGS.COPYRIGHT)
    expect(r.year).toBe(String(new Date().getFullYear()))
    expect(r.post).toContain('Luis Krötz')

    // Missing-© arm — a rights string without the glyph renders unsegmented.
    store.commit(LANG_MUTATIONS.SET_COMPONENT_LANG, {
      'source-code': { rights: 'Reserved Luis Krötz, {year}' },
    })

    const noCopy = rightsParts()

    expect(noCopy.pre).toBe(rightsText())
    expect(noCopy.copy).toBe(CHAR_STRINGS.EMPTY)

    // Missing-year arm — © present but no {year} placeholder lands in pre too.
    store.commit(LANG_MUTATIONS.SET_COMPONENT_LANG, {
      'source-code': { rights: 'Reserved © Luis Krötz' },
    })

    const noYear = rightsParts()

    expect(noYear.pre).toBe(`Reserved ${CHAR_STRINGS.COPYRIGHT} Luis Krötz`)
    expect(noYear.year).toBe(CHAR_STRINGS.EMPTY)

    // Restore the bundled dictionaries for downstream suites.
    store.commit(LANG_MUTATIONS.SET_COMPONENT_LANG, {})
  })

  test('versionStamp joins the baked version and build id only when both exist', () => {
    const prevEnv = globalThis.__VITE_ENV__

    // Fully baked env — the footer line renders 'v{app} / build {id}'.
    globalThis.__VITE_ENV__ = {
      VITE_APP_VERSION: TEST_VERSION.APP,
      VITE_BUILD_ID: TEST_VERSION.BUILD,
    }

    expect(versionStamp()).toBe(`v${TEST_VERSION.APP} / build ${TEST_VERSION.BUILD}`)

    // Half-baked arms — a lone var never becomes a malformed stamp.
    globalThis.__VITE_ENV__ = { VITE_APP_VERSION: TEST_VERSION.APP }

    expect(versionStamp()).toBe(CHAR_STRINGS.EMPTY)

    globalThis.__VITE_ENV__ = { VITE_BUILD_ID: TEST_VERSION.BUILD }

    expect(versionStamp()).toBe(CHAR_STRINGS.EMPTY)

    // Unset env — import.meta.env itself is absent under Jest.
    globalThis.__VITE_ENV__ = undefined

    expect(versionStamp()).toBe(CHAR_STRINGS.EMPTY)

    globalThis.__VITE_ENV__ = prevEnv
  })
})
