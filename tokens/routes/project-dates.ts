/**
 * @file tokens/routes/project-dates.ts
 * @description Git-derived publication and modification timestamps for every
 * portfolio project slug, matching `database.json` (`translations.en.projects`).
 *
 * The live Firebase RTDB payload omits `date`/`modified`; bundling the exact
 * snapshot stamps here lets runtime `<view-project>` hydration preserve
 * `NewsArticle.datePublished`, `NewsArticle.dateModified`, and
 * `VideoObject.uploadDate` instead of stripping them when replacing the
 * prerendered JSON-LD graph.
 */

/** Git-derived publication and modification ISO 8601 timestamps for a project. */
export interface ProjectDateStamp {
  /** First-published ISO 8601 timestamp (feeds `datePublished` and `uploadDate`). */
  readonly date: string
  /** Last-modified ISO 8601 timestamp (feeds `dateModified`). */
  readonly modified: string
}

/**
 * Exact git-derived stamps keyed by canonical portfolio project slug.
 * Kept in sync with `database.json` by `seo-route-parity.test.js`.
 */
export const PROJECT_DATES: Readonly<Record<string, ProjectDateStamp>> = Object.freeze({
  'dell-design-system': Object.freeze({
    date: '2026-10-11T23:18:16-03:00',
    modified: '2026-11-16T13:07:27-03:00',
  }),
  aboutmarco: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  cecerele: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  cicb: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  coza: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  melissa: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  metcha: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  'mini-melissa': Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  mor: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  'nathalia-bond': Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  sage: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  transa: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
  vibra: Object.freeze({
    date: '2026-08-11T14:35:01-03:00',
    modified: '2026-10-27T00:58:59-03:00',
  }),
})
