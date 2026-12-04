/**
 * @file string-tails.test.js
 * @description Coverage tails for core/utils/string.ts — iterated HTML
 * stripping, entity escaping, slug folding and the meta-description
 * compactor used by route head-sync and the locale-page generator.
 */
import {
  stripHtml,
  escapeHtml,
  sanitizeAttrString,
  slugify,
  mediaSlugSeq,
  splitDrawSentences,
  toMetaDescription,
  excerptHeading,
  fitSeoText,
  fitSeoMediaLabel,
  mediaTitleFor,
  SEO_TITLE_MAX,
} from '@core/utils/string.js'
import { CHAR_STRINGS } from '@core/tokens/strings/chars.js'
import { MEDIA_SLUG_MAX_LENGTH } from '@core/tokens/routes/aliases.js'

describe('string utils tails', () => {
  test('stripHtml iterates until no reassembled tag survives', () => {
    expect(stripHtml('<b>bold</b> and <scr<script>ipt> tail')).toBe('bold and ipt> tail')
    expect(stripHtml('plain')).toBe('plain')
    expect(stripHtml('')).toBe(CHAR_STRINGS.EMPTY)
    expect(stripHtml(42)).toBe(CHAR_STRINGS.EMPTY)
    expect(stripHtml(null)).toBe(CHAR_STRINGS.EMPTY)
  })

  test('escapeHtml escapes markup-significant characters once', () => {
    expect(escapeHtml('<a href="x">&amp;\'')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;amp;&#39;')
    expect(escapeHtml('')).toBe(CHAR_STRINGS.EMPTY)
    expect(escapeHtml(null)).toBe(CHAR_STRINGS.EMPTY)
  })

  test('sanitizeAttrString strips handlers and scriptable URLs, keeps presentation attrs', () => {
    expect(sanitizeAttrString('')).toBe(CHAR_STRINGS.EMPTY)
    expect(sanitizeAttrString(null)).toBe(CHAR_STRINGS.EMPTY)
    expect(sanitizeAttrString(42)).toBe(CHAR_STRINGS.EMPTY)

    // Event handlers drop entirely; surrounding attrs survive untouched.
    expect(sanitizeAttrString(' class="a" onclick="x()" title="t"')).toBe(' class="a"  title="t"')
    expect(sanitizeAttrString(" onmouseover='y()'")).toBe(' ')

    // Scriptable URL schemes are neutralized inside URL-bearing attrs.
    expect(sanitizeAttrString(' href="javascript:alert(1)"')).toBe(' href=""')
    expect(sanitizeAttrString('href=JaVaScRiPt:alert(1)')).toBe('href=')
    expect(sanitizeAttrString(" src='vbscript:x'")).toBe(" src=''")

    // data: survives only for raster image types — svg/html data URIs strip.
    expect(sanitizeAttrString(' src="data:image/png;base64,AAA"')).toBe(
      ' src="data:image/png;base64,AAA"'
    )
    expect(sanitizeAttrString(' src="data:image/svg+xml;base64,AAA"')).toBe(' src=""')
    expect(sanitizeAttrString(' href="data:text/html,x"')).toBe(' href=""')
  })

  test('slugify folds case, punctuation and whitespace runs', () => {
    expect(slugify('METCHA — Leather!')).toBe('metcha-leather')
    expect(slugify('  Sp ace_thing  ')).toBe('sp-ace-thing')
    expect(slugify('')).toBe(CHAR_STRINGS.EMPTY)
    expect(slugify(null)).toBe(CHAR_STRINGS.EMPTY)
  })

  test('slugify transliterates Cyrillic labels into latin slugs', () => {
    expect(slugify('фон бренда и структура макета')).toBe('fon-brenda-i-struktura-maketa')
    expect(slugify('Мелисса')).toBe('melissa')
    expect(slugify('вся страница')).toBe('vsya-stranica')
  })

  test('splitDrawSentences splits on terminal punctuation + whitespace only', () => {
    expect(splitDrawSentences('One. Two! Three?')).toEqual(['One.', 'Two!', 'Three?'])
    expect(splitDrawSentences('Built with Three.js today')).toEqual(['Built with Three.js today'])
    expect(splitDrawSentences('')).toEqual([])
    expect(splitDrawSentences(null)).toEqual([])
  })

  test('mediaSlugSeq numbers repeated label slugs in document order', () => {
    const seen = new Map()

    expect(mediaSlugSeq(seen, 'Fórum 2020, Full page')).toBe('forum-2020-full-page')
    expect(mediaSlugSeq(seen, 'Fórum 2020: Full Page')).toBe('forum-2020-full-page-2')
    expect(mediaSlugSeq(seen, 'forum 2020 FULL PAGE')).toBe('forum-2020-full-page-3')
    expect(mediaSlugSeq(seen, 'Mobile tour')).toBe('mobile-tour')
    expect(mediaSlugSeq(seen, '!!!')).toBe(CHAR_STRINGS.EMPTY)
    expect(mediaSlugSeq(seen, '')).toBe(CHAR_STRINGS.EMPTY)
  })

  test('mediaSlugSeq reserves generated ordinals against literal numbered captions', () => {
    const seen = new Map()

    expect(mediaSlugSeq(seen, 'Tour')).toBe('tour')
    expect(mediaSlugSeq(seen, 'Tour')).toBe('tour-2')
    expect(mediaSlugSeq(seen, 'Tour 2')).toBe('tour-2-2')

    const reversed = new Map()

    expect(mediaSlugSeq(reversed, 'Tour 2')).toBe('tour-2')
    expect(mediaSlugSeq(reversed, 'Tour')).toBe('tour')
    expect(mediaSlugSeq(reversed, 'Tour')).toBe('tour-3')
  })

  test('mediaSlugSeq caps monster labels on a hyphen boundary', () => {
    const seen = new Map()
    const long = `${'word '.repeat(50)}tail` // 200+ char label → over-long slug

    const slug = mediaSlugSeq(seen, long)
    const full = slugify(long)

    expect(slug.length).toBeLessThanOrEqual(MEDIA_SLUG_MAX_LENGTH)
    expect(slug.endsWith('-')).toBe(false)
    // Ends on a word boundary: it is a prefix of the full slug followed by '-'.
    expect(full.startsWith(`${slug}-`)).toBe(true)
  })

  test('mediaSlugSeq still ordinals labels whose caps collide', () => {
    const seen = new Map()
    const sharedHead = 'same '.repeat(30)

    const first = mediaSlugSeq(seen, `${sharedHead}alpha`)
    const second = mediaSlugSeq(seen, `${sharedHead}beta`)

    expect(first.length).toBeLessThanOrEqual(MEDIA_SLUG_MAX_LENGTH)
    expect(second).toBe(`${first}-2`)
  })

  test('mediaSlugSeq leaves short labels untouched', () => {
    const seen = new Map()

    expect(mediaSlugSeq(seen, 'Mobile tour')).toBe('mobile-tour')
  })

  test('toMetaDescription strips markup, decodes entities, collapses whitespace', () => {
    const html = 'Hi, <b>I&#39;m</b> Luis,<br />a&nbsp; Software &amp; UX &quot;dev&quot;'

    expect(toMetaDescription(html)).toBe('Hi, I\'m Luis, a Software & UX "dev"')
  })

  test('toMetaDescription cuts overlong text at the last word boundary', () => {
    const long = `word${CHAR_STRINGS.SPACE_CHAR}`.repeat(60)

    const out = toMetaDescription(long)

    expect(out.length).toBeLessThanOrEqual(160)
    expect(out.endsWith('word')).toBe(true)
  })

  test('toMetaDescription honors a custom max and empty input', () => {
    expect(toMetaDescription('alpha beta gamma', 10)).toBe('alpha')
    expect(toMetaDescription('short', 160)).toBe('short')
    expect(toMetaDescription('')).toBe(CHAR_STRINGS.EMPTY)
    expect(toMetaDescription(null)).toBe(CHAR_STRINGS.EMPTY)
  })

  test('fitSeoText keeps short text and ellipsizes at word or character boundaries', () => {
    expect(fitSeoText('alpha beta', 20)).toBe('alpha beta')
    expect(fitSeoText('alpha beta gamma', 10)).toBe(`alpha${CHAR_STRINGS.ELLIPSIS}`)
    expect(fitSeoText('alphabetagamma', 8)).toBe(`alphabe${CHAR_STRINGS.ELLIPSIS}`)
    expect(fitSeoText(null, 8)).toBe(CHAR_STRINGS.EMPTY)
  })

  test('fitSeoMediaLabel preserves both caption edges', () => {
    const caption = 'Transa article tour shared subject prefix alpha beta gamma omega'

    expect(fitSeoMediaLabel('alpha beta', 20)).toBe('alpha beta')
    expect(fitSeoMediaLabel(null, 20)).toBe(CHAR_STRINGS.EMPTY)
    expect(fitSeoMediaLabel(caption, 20)).toBe(`Transa artic${CHAR_STRINGS.ELLIPSIS}a omega`)
    expect(fitSeoMediaLabel('alphabetagammaomega', 8)).toBe(`alpha${CHAR_STRINGS.ELLIPSIS}ga`)
    expect(fitSeoMediaLabel('alphabetagammaomega', 1)).toBe(CHAR_STRINGS.ELLIPSIS)
  })

  test('mediaTitleFor keeps a complete short asset/project/brand title', () => {
    expect(mediaTitleFor('Project', 'Hero video', 'Brand')).toBe('Hero video | Project | Brand')
  })

  test('mediaTitleFor gives the unique asset label the full remaining budget', () => {
    const title = mediaTitleFor(
      'Project',
      'A very long editorial media caption that would otherwise consume the whole SERP title budget',
      'Brand'
    )

    expect(title.length).toBeLessThanOrEqual(SEO_TITLE_MAX)
    expect(title.endsWith(' | Project')).toBe(true)
    expect(title).not.toContain('Brand')
    expect(title).toContain(CHAR_STRINGS.ELLIPSIS)
  })

  test('mediaTitleFor strips a repeated project prefix before truncating the asset', () => {
    const title = mediaTitleFor(
      'Dell Design System',
      'Dell Design System Data Visualization: Area Chart component',
      'Brand'
    )

    expect(title).toBe('Data Visualization: Are…Chart component | Dell Design System')
    expect(title.length).toBeLessThanOrEqual(SEO_TITLE_MAX)
  })

  test('mediaTitleFor drops only the brand when the asset/project title fits', () => {
    const label = 'a'.repeat(56)

    expect(mediaTitleFor('P', label, 'A substantially long brand suffix')).toBe(`${label} | P`)
  })

  test('mediaTitleFor survives empty inputs and an exactly repeated project prefix', () => {
    const project = 'A substantially longer project name that cannot fit alongside the asset'

    expect(mediaTitleFor(null, 'a'.repeat(90), 'Brand').length).toBeLessThanOrEqual(SEO_TITLE_MAX)
    expect(mediaTitleFor(project, null, 'Brand').length).toBeLessThanOrEqual(SEO_TITLE_MAX)
    expect(mediaTitleFor(project, project, 'Brand').length).toBeLessThanOrEqual(SEO_TITLE_MAX)
  })

  test('mediaTitleFor compacts an overlong project name within the title budget', () => {
    const title = mediaTitleFor(
      'A substantially longer project name that cannot fit alongside the asset',
      'Hero video',
      'Brand'
    )

    expect(title.length).toBeLessThanOrEqual(SEO_TITLE_MAX)
    expect(title.startsWith('Hero video | ')).toBe(true)
    expect(title).toContain(CHAR_STRINGS.ELLIPSIS)
    expect(title).not.toContain('project name')
  })

  test('excerptHeading keeps short text whole and ellipsizes long leads', () => {
    expect(excerptHeading('Dell Design System v2: Card component')).toBe(
      'Dell Design System v2: Card component'
    )

    const long = 'one two three four five six seven eight nine ten'

    expect(excerptHeading(long)).toBe(
      `one two three four five six seven eight${CHAR_STRINGS.ELLIPSIS}`
    )
  })

  test('excerptHeading strips markup, collapses whitespace, guards empty input', () => {
    expect(excerptHeading('  <b>Alpha</b>   beta\n\ngamma  ')).toBe('Alpha beta gamma')
    expect(excerptHeading('')).toBe(CHAR_STRINGS.EMPTY)
    expect(excerptHeading(null)).toBe(CHAR_STRINGS.EMPTY)
    expect(excerptHeading('   ')).toBe(CHAR_STRINGS.EMPTY)
    expect(excerptHeading('<br/><br/>')).toBe(CHAR_STRINGS.EMPTY)
  })
})
