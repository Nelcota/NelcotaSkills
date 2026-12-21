import { bunParsers } from './bun-parsers.ts'

export type Frontmatter = {
  data: unknown
  body: string
}

// The closing --- starts its own line, so a --- at the end of a value does not close the header.
const FRONTMATTER = /^---\r?\n(?:([\s\S]*?)\r?\n)?---(?:\r?\n|$)/

/** Parses a YAML document; null when it is not valid YAML. */
export const readYaml = (yaml: string): { data: unknown } | null => {
  try {
    const data = bunParsers().YAML.parse(yaml)

    return { data }
  } catch {
    return null
  }
}

/** Splits a Markdown file into its YAML frontmatter and body. Returns null without one. */
export const parseFrontmatter = (text: string): Frontmatter | null => {
  const source = text.replace(/^﻿/, '')
  const match = FRONTMATTER.exec(source)

  if (match === null) return null

  const yaml = readYaml(match[1] ?? '')

  if (yaml === null) return null

  return { data: yaml.data, body: source.slice(match[0].length).trim() }
}
