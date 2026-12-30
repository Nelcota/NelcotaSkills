import type { LocationRewrite } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'

/** The prerendered error pages, by the id their title gets in `ErrorScreen` and the route that renders them. */
export const ERROR_PAGES = {
  notFound: { id: 'not-found', path: '/404' },
  serverError: { id: 'server-error', path: '/500' },
  maintenance: { id: 'maintenance', path: '/503' },
  sessionEnded: { id: 'session-ended', path: '/401' },
  offline: { id: 'offline', path: '/sem-internet' },
} as const

const findServedErrorPath = () => {
  const page = Object.values(ERROR_PAGES).find(
    ({ id }) => document.getElementById(`${id}-title`) !== null,
  )

  if (page === undefined) return undefined

  return page.path
}

const swapPath = (url: URL, from: string, to: string) => {
  if (url.pathname !== from) return undefined

  const swapped = new URL(url)

  swapped.pathname = to

  return swapped
}

const readServedErrorPage = (): LocationRewrite | undefined => {
  const errorPath = findServedErrorPath()

  if (errorPath === undefined) return undefined

  const failedPath = window.location.pathname

  if (failedPath === errorPath) return undefined

  return {
    input: ({ url }) => swapPath(url, failedPath, errorPath),
    output: ({ url }) => swapPath(url, errorPath, failedPath),
  }
}

/**
 * Caddy answers a failed address with a prerendered error page, but the browser keeps the
 * address. Left alone, the router would render that address again once the page loads and
 * replace the error with it. Reading the failed address as the error route keeps the page the
 * server sent, and the address bar keeps the address the visitor asked for. Only the browser
 * has a served page to read, so the server build gets no rewrite.
 */
export const createErrorPageRewrite = createIsomorphicFn().client(readServedErrorPage)
