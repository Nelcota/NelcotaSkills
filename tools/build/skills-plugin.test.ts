import { expect, test } from 'bun:test'
import { resolve } from 'node:path'

import type { SkillProduct } from '#contract'
import { readSkills, type Skill } from '#core'

import { contentTypeOf, planPublicFiles, publicPathOf } from './skills-plugin'

const fixtures = resolve('src/core/__fixtures__/valid/skills')

const product: SkillProduct = {
  order: 1,
  title: 'E-mail curto',
  line: 'Escreve menos.',
  use: 'Para e-mails longos.',
  isFree: true,
  example: 'print',
  labels: { before: 'Antes', after: 'Depois' },
  captions: { before: 'Longo', after: 'Curto' },
  result: 'De 40 para 6 palavras',
  badge: null,
  changes: [],
  asks: [],
  does: [],
}

/** Puts `email-writer` on the site: `plain-skill` stays without a page. */
const withProduct = (skill: Skill): Skill => {
  if (skill.page === null) return skill

  return { ...skill, page: { ...skill.page, product } }
}

const plan = async () => {
  const result = await readSkills(fixtures)

  if (!result.ok) throw new Error(JSON.stringify(result.issues))

  return planPublicFiles(result.value.map(withProduct))
}

test('publishes every showcase picture under a hashed name, plus the crawler files', async () => {
  const files = await plan()
  const paths = [...files.keys()]

  expect(paths).toContain('sitemap.xml')
  expect(paths).toContain('robots.txt')
  expect(paths).toContain('llms.txt')
  expect(
    paths.filter((path) => path.startsWith('showcase/email-writer/print/')),
  ).not.toHaveLength(0)
  expect(paths.every((path) => !path.startsWith('/'))).toBe(true)
})

test('the sitemap lists only the skills that have a page', async () => {
  const sitemap = await (await plan()).get('sitemap.xml')?.()

  expect(String(sitemap)).toContain('/skills/email-writer</loc>')
  expect(String(sitemap)).not.toContain('plain-skill')
})

test('llms.txt lists the skills that have a page, and their SKILL.md', async () => {
  const llms = String(await (await plan()).get('llms.txt')?.())

  expect(llms).toContain('(https://skills.nelcota.com/skills/email-writer)')
  expect(llms).toContain('/skills/email-writer/SKILL.md)')
  expect(llms).not.toContain('plain-skill')
})

test('a scaled picture is encoded as WebP only when it is read', async () => {
  const files = await plan()
  const webp = [...files.keys()].find((path) => path.endsWith('.webp'))

  expect(webp).toBeDefined()

  const bytes = await files.get(webp ?? '')?.()

  if (!(bytes instanceof Uint8Array)) throw new Error('expected the encoded picture')

  expect(new TextDecoder().decode(bytes.subarray(8, 12))).toBe('WEBP')
})

test('development serves each published file with its type', () => {
  expect(contentTypeOf('showcase/a/b/antes.1a2b.640.webp')).toBe('image/webp')
  expect(contentTypeOf('showcase/a/b/depois.1a2b.webm')).toBe('video/webm')
  expect(contentTypeOf('sitemap.xml')).toBe('application/xml; charset=utf-8')
  expect(contentTypeOf('robots.txt')).toBe('text/plain; charset=utf-8')
  expect(contentTypeOf('file.bin')).toBe('application/octet-stream')
})

test('development answers only the paths it publishes, decoded', () => {
  expect(publicPathOf('/showcase/a%20b/x.webp?v=1')).toBe('showcase/a b/x.webp')
  expect(publicPathOf('/sitemap.xml')).toBe('sitemap.xml')
  expect(publicPathOf('/robots.txt')).toBe('robots.txt')
  expect(publicPathOf('/llms.txt')).toBe('llms.txt')
  expect(publicPathOf('/skills/nelcota-chaos')).toBeNull()
  expect(publicPathOf('/@vite/client')).toBeNull()
  expect(publicPathOf('/showcase/%E0%A4%A')).toBeNull()
})
