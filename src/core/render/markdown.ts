import type { RenderOptions, UrlTransform } from '@tanstack/markdown'
import { autolinksExtension } from '@tanstack/markdown/extensions/autolinks'
import { renderHtml } from '@tanstack/markdown/html'

import { highlightCode } from './highlight.ts'
import { sanitizeHtml } from './sanitize.ts'
import { isSafePublishedUrl } from './url-policy.ts'

/**
 * A relative address, such as references/axes.md, points to a file of the skill folder. That
 * file is installed with the skill, not served by the site, so the link would open a missing
 * page: it is kept as text instead. Unsafe schemes and protocol-relative URLs (//...) are also
 * dropped.
 */
const keepSafePublishedUrl: UrlTransform = (url, kind, defaultUrl) => {
  const raw = url.trim()
  const candidate = defaultUrl.trim()

  if (!isSafePublishedUrl(raw, kind) || !isSafePublishedUrl(candidate, kind)) return null

  return candidate
}

/**
 * Like the skills are written: tables, strikethrough, footnotes and task lists, and bare
 * addresses become links. The frontmatter is read before this, so a leading `---` is a rule.
 * Headings get no ids: the page has its own (#skills, #instalar), and the before and after
 * examples repeat the same headings.
 * Raw HTML is escaped and the rendered output is sanitized at build time as defense-in-depth.
 */
const OPTIONS: RenderOptions = {
  frontmatter: false,
  headingIds: false,
  allowHtml: false,
  urlTransform: keepSafePublishedUrl,
  extensions: [autolinksExtension()],
  highlighter: highlightCode,
}

/** Renders Markdown to sanitized HTML with TanStack Markdown. Runs at build time only. */
export const renderMarkdown = (text: string): string => {
  return sanitizeHtml(renderHtml(text, OPTIONS))
}
