import { t } from '#shared/i18n'

import { SHARE_IMAGE, toAbsoluteUrl } from './site.ts'

type PageHeadInput = {
  path: string
  title: string
  description: string
}

/** Link preview tags every page shares. Pages add their own title, description and address. */
export const buildSiteMeta = () => {
  return [
    { property: 'og:site_name', content: t('app.name') },
    { property: 'og:type', content: 'website' },
    { property: 'og:locale', content: t('app.language').replace('-', '_') },
    { property: 'og:image', content: toAbsoluteUrl(SHARE_IMAGE.path) },
    { property: 'og:image:width', content: String(SHARE_IMAGE.width) },
    { property: 'og:image:height', content: String(SHARE_IMAGE.height) },
    { property: 'og:image:alt', content: t('app.shareImageAlt') },
    { name: 'twitter:card', content: 'summary_large_image' },
  ]
}

/** The title, description, preview and canonical address of one indexable page. */
export const buildPageHead = ({ path, title, description }: PageHeadInput) => {
  const url = toAbsoluteUrl(path)

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
    ],
    links: [{ rel: 'canonical', href: url }],
  }
}

/** A page of the customer's area: only its owner opens it, so search engines leave it out. */
export const buildAccountHead = (title: string) => {
  return {
    meta: [{ title: t('app.pageTitle', { title }) }, { name: 'robots', content: 'noindex' }],
  }
}

/** Error pages answer at any address, so search engines should not keep them. */
export const buildErrorHead = (title: string) => {
  return {
    meta: [{ title }, { name: 'robots', content: 'noindex' }],
  }
}

type MatchState = {
  status: string
  _notFound?: boolean | undefined
}

const findFailureTitle = (matches: readonly MatchState[]) => {
  if (matches.some((match) => match.status === 'error')) return t('errors.serverErrorTitle')

  const isMissing = matches.some(
    (match) => match.status === 'notFound' || match._notFound === true,
  )

  if (isMissing) return t('errors.notFoundTitle')

  return null
}

/**
 * The site title, or the error title when the router shows an error instead of the page. Route
 * heads run from the root down to the route that failed, so the root is the one that always sees it.
 */
export const buildDocumentTitle = (matches: readonly MatchState[]) => {
  const failureTitle = findFailureTitle(matches)

  if (failureTitle === null) return [{ title: t('app.title') }]

  return buildErrorHead(failureTitle).meta
}
