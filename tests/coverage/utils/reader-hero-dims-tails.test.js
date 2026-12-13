/**
 * @file reader-hero-dims-tails.test.js
 * @description Coverage tails for the prerendered-reader hero dimension handoff.
 */

import {
  readerHeroDims,
  readerHeroDimsOr,
  stampReaderHeroDims,
} from '@core/utils/reader-hero-dims.js'
import { HTML_TAGS } from '@core/tokens/elements/html.js'
import { MEDIA_ATTRS } from '@core/tokens/attrs/media.js'
import { READER_STRINGS } from '@core/tokens/strings/reader.js'
import { ROUTE_PATHS } from '@core/tokens/routes/paths.js'

describe('reader hero dimension handoff', () => {
  afterEach(() => {
    if (globalThis.window) delete window[READER_STRINGS.WINDOW_HERO_DIMS]
  })

  test('stamps the first dimensioned figure image and reads it back', () => {
    const article = document.createElement(HTML_TAGS.ARTICLE)
    const figure = document.createElement(HTML_TAGS.FIGURE)
    const image = document.createElement(HTML_TAGS.IMG)

    image.setAttribute(MEDIA_ATTRS.WIDTH, '1920')
    image.setAttribute(MEDIA_ATTRS.HEIGHT, '693')
    figure.appendChild(image)
    article.appendChild(figure)

    stampReaderHeroDims(article, [ROUTE_PATHS.PORTFOLIO_SEGMENT, 'sample-project'])

    expect(readerHeroDims()).toEqual([1920, 693])
    expect(readerHeroDimsOr(16, 9)).toEqual([1920, 693])
  })

  test('accepts a dimensioned figure video as the hero source', () => {
    const article = document.createElement(HTML_TAGS.ARTICLE)
    const figure = document.createElement(HTML_TAGS.FIGURE)
    const video = document.createElement(HTML_TAGS.VIDEO)

    video.setAttribute(MEDIA_ATTRS.WIDTH, '1280')
    video.setAttribute(MEDIA_ATTRS.HEIGHT, '720')
    figure.appendChild(video)
    article.appendChild(figure)

    stampReaderHeroDims(article, [ROUTE_PATHS.PORTFOLIO_SEGMENT, 'sample-project'])

    expect(readerHeroDims()).toEqual([1280, 720])
  })

  test('ignores articles without media or without usable dimensions', () => {
    const empty = document.createElement(HTML_TAGS.ARTICLE)

    stampReaderHeroDims(empty, [ROUTE_PATHS.PORTFOLIO_SEGMENT, 'sample-project'])
    expect(readerHeroDims()).toBeNull()

    const article = document.createElement(HTML_TAGS.ARTICLE)
    const figure = document.createElement(HTML_TAGS.FIGURE)
    const image = document.createElement(HTML_TAGS.IMG)

    image.setAttribute(MEDIA_ATTRS.WIDTH, 'invalid')
    image.setAttribute(MEDIA_ATTRS.HEIGHT, '0')
    figure.appendChild(image)
    article.appendChild(figure)

    stampReaderHeroDims(article, [ROUTE_PATHS.PORTFOLIO_SEGMENT, 'sample-project'])

    expect(readerHeroDims()).toBeNull()

    image.setAttribute(MEDIA_ATTRS.WIDTH, '0')
    image.setAttribute(MEDIA_ATTRS.HEIGHT, '480')
    stampReaderHeroDims(article, [ROUTE_PATHS.PORTFOLIO_SEGMENT, 'sample-project'])

    expect(readerHeroDims()).toBeNull()

    image.setAttribute(MEDIA_ATTRS.WIDTH, '640')
    image.setAttribute(MEDIA_ATTRS.HEIGHT, '0')
    stampReaderHeroDims(article, [ROUTE_PATHS.PORTFOLIO_SEGMENT, 'sample-project'])

    expect(readerHeroDims()).toBeNull()
  })

  test('does not seed the project hero from a media watch-page figure', () => {
    const article = document.createElement(HTML_TAGS.ARTICLE)
    const figure = document.createElement(HTML_TAGS.FIGURE)
    const image = document.createElement(HTML_TAGS.IMG)

    image.setAttribute(MEDIA_ATTRS.WIDTH, '640')
    image.setAttribute(MEDIA_ATTRS.HEIGHT, '480')
    figure.appendChild(image)
    article.appendChild(figure)

    stampReaderHeroDims(article, [ROUTE_PATHS.PORTFOLIO_SEGMENT, 'sample-project', 'sample-media'])

    expect(readerHeroDims()).toBeNull()

    stampReaderHeroDims(article, [])

    expect(readerHeroDims()).toBeNull()
  })

  test('falls back when no dimensions were captured', () => {
    expect(readerHeroDimsOr(1600, 900)).toEqual([1600, 900])
  })

  test('rejects malformed handoff tuples', () => {
    window[READER_STRINGS.WINDOW_HERO_DIMS] = 'not-a-tuple'
    expect(readerHeroDims()).toBeNull()

    window[READER_STRINGS.WINDOW_HERO_DIMS] = [Number.NaN, 0]
    expect(readerHeroDims()).toBeNull()

    window[READER_STRINGS.WINDOW_HERO_DIMS] = [640, Number.NaN]
    expect(readerHeroDims()).toBeNull()

    window[READER_STRINGS.WINDOW_HERO_DIMS] = [640, 0]
    expect(readerHeroDims()).toBeNull()

    window[READER_STRINGS.WINDOW_HERO_DIMS] = ['640', 360]
    expect(readerHeroDims()).toBeNull()

    window[READER_STRINGS.WINDOW_HERO_DIMS] = [640, 360]
    expect(readerHeroDims()).toEqual([640, 360])
  })

  test('is a no-op outside a browser window', () => {
    const previousWindow = globalThis.window
    const article = document.createElement(HTML_TAGS.ARTICLE)

    delete globalThis.window

    try {
      expect(readerHeroDims()).toBeNull()
      expect(readerHeroDimsOr(800, 450)).toEqual([800, 450])
      expect(() =>
        stampReaderHeroDims(article, [ROUTE_PATHS.PORTFOLIO_SEGMENT, 'sample-project'])
      ).not.toThrow()
    } finally {
      globalThis.window = previousWindow
    }
  })
})
