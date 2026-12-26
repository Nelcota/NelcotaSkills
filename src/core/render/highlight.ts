import { createHighlighter, renderNodesToHtml, renderTokens } from '@tanstack/highlight/core'
import { css } from '@tanstack/highlight/languages/css'
import { html } from '@tanstack/highlight/languages/html'
import { js } from '@tanstack/highlight/languages/js'
import { json } from '@tanstack/highlight/languages/json'
import { plaintext } from '@tanstack/highlight/languages/plaintext'
import { shell } from '@tanstack/highlight/languages/shell'
import { ts } from '@tanstack/highlight/languages/ts'
import { tsx } from '@tanstack/highlight/languages/tsx'
import { yaml } from '@tanstack/highlight/languages/yaml'
import type { CodeHighlighter } from '@tanstack/markdown'

import { decorateDiff, diff } from './diff-language.ts'

/**
 * The languages skills write their examples in. Any other fence stays plain, escaped text.
 * Registering js and css also lets html color its <script> and <style> blocks.
 */
const highlighter = createHighlighter({
  languages: [plaintext, shell, css, html, js, ts, tsx, json, yaml, diff],
})

/**
 * Colors the code inside a Markdown fence with token classes (th-keyword, th-string...). The
 * colors themselves come from the design tokens in global.css. A diff also gets one element per
 * line, for the tint of the added and removed ones.
 */
export const highlightCode: CodeHighlighter = (code, lang) => {
  const result = highlighter.tokenize(code, lang === undefined ? {} : { lang })
  const decorations = result.lang === 'diff' ? decorateDiff(code) : []

  return renderNodesToHtml(renderTokens(result.tokens, { decorations }))
}
