import { createHtmlRewriter, type RewriterElement } from '../runtime/bun-parsers.ts'
import { isExternalHttpUrl, isSafePublishedUrl } from './url-policy.ts'

const ALLOWED_TAGS = new Set([
  'a',
  'b',
  'blockquote',
  'br',
  'code',
  'del',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'img',
  'input',
  'kbd',
  'li',
  'ol',
  'p',
  'pre',
  'section',
  'span',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr',
  'ul',
])

const GLOBAL_ATTRS = new Set(['class', 'id', 'title'])

const TAG_ATTRS: Readonly<Record<string, ReadonlySet<string>>> = {
  a: new Set([
    'href',
    'rel',
    'aria-label',
    'aria-describedby',
    'data-footnote-ref',
    'data-footnote-backref',
  ]),
  img: new Set(['src', 'alt']),
  input: new Set(['type', 'checked', 'disabled']),
  ol: new Set(['start']),
  pre: new Set(['data-lang']),
  section: new Set(['data-footnotes']),
}

const isAllowedAttr = (tag: string, name: string) => {
  if (GLOBAL_ATTRS.has(name)) return true

  return TAG_ATTRS[tag]?.has(name) ?? false
}

const stripDisallowedAttributes = (element: RewriterElement, tag: string) => {
  const names = [...element.attributes].map(([name]) => name)

  for (const name of names) {
    if (!isAllowedAttr(tag, name.toLowerCase())) element.removeAttribute(name)
  }
}

const sanitizeLink = (element: RewriterElement) => {
  const href = element.getAttribute('href')

  if (href === null) return

  if (!isSafePublishedUrl(href, 'link')) {
    element.removeAttribute('href')

    return
  }

  if (isExternalHttpUrl(href)) element.setAttribute('rel', 'noopener noreferrer')
}

const sanitizeImage = (element: RewriterElement) => {
  const src = element.getAttribute('src')

  if (src === null || isSafePublishedUrl(src, 'image')) return

  element.removeAttribute('src')
}

const sanitizeElement = (element: RewriterElement) => {
  const tag = element.tagName.toLowerCase()

  if (!ALLOWED_TAGS.has(tag)) {
    element.remove()

    return
  }

  if (tag === 'input' && element.getAttribute('type')?.toLowerCase() !== 'checkbox') {
    element.remove()

    return
  }

  stripDisallowedAttributes(element, tag)

  if (tag === 'input') element.setAttribute('disabled', '')

  if (tag === 'a') sanitizeLink(element)

  if (tag === 'img') sanitizeImage(element)
}

/**
 * Sanitizes build-time HTML through Bun's HTMLRewriter (lol-html) using a strict allowlist of
 * elements, attributes and URL protocols, removing unsafe tags with their content and comments.
 */
export const sanitizeHtml = (html: string): string => {
  if (html.length === 0) return ''

  return createHtmlRewriter()
    .on('*', { element: sanitizeElement })
    .onDocument({ comments: (comment) => comment.remove() })
    .transform(html)
}
