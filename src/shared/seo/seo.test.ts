import { expect, test } from 'bun:test'

import { skillPath } from '#contract'

import {
  buildDocumentTitle,
  buildErrorHead,
  buildLlmsTxt,
  buildPageHead,
  buildRobots,
  buildSiteMeta,
  buildSitemap,
} from '.'

test('gives a page its preview tags and a canonical address on the site domain', () => {
  const head = buildPageHead({
    path: skillPath('nelcota-sidebar'),
    title: 'nelcota-sidebar · Nelcota Skills',
    description: 'Sidebar recolhível.',
  })

  expect(head.links).toEqual([
    { rel: 'canonical', href: 'https://skills.nelcota.com/skills/nelcota-sidebar' },
  ])
  expect(head.meta).toContainEqual({
    property: 'og:url',
    content: 'https://skills.nelcota.com/skills/nelcota-sidebar',
  })
  expect(head.meta).toContainEqual({
    property: 'og:title',
    content: 'nelcota-sidebar · Nelcota Skills',
  })
  expect(head.meta).toContainEqual({ name: 'description', content: 'Sidebar recolhível.' })
})

test('points every preview to the shared picture with its size and the page locale', () => {
  const meta = buildSiteMeta()

  expect(meta).toContainEqual({
    property: 'og:image',
    content: 'https://skills.nelcota.com/og.jpg',
  })
  expect(meta).toContainEqual({ property: 'og:image:width', content: '1200' })
  expect(meta).toContainEqual({ property: 'og:locale', content: 'pt_BR' })
  expect(meta).toContainEqual({ name: 'twitter:card', content: 'summary_large_image' })
})

test('titles an error page and keeps it out of search results', () => {
  expect(buildErrorHead('Página não encontrada').meta).toEqual([
    { title: 'Página não encontrada' },
    { name: 'robots', content: 'noindex' },
  ])
})

test('lists each page once in the sitemap with its full address', () => {
  const sitemap = buildSitemap(['/', skillPath('nelcota-sidebar')])

  expect(sitemap).toStartWith('<?xml version="1.0" encoding="UTF-8"?>')
  expect(sitemap).toContain('<loc>https://skills.nelcota.com/</loc>')
  expect(sitemap).toContain('<loc>https://skills.nelcota.com/skills/nelcota-sidebar</loc>')
  expect(sitemap.match(/<url>/g)).toHaveLength(2)
})

test('escapes characters that would break the sitemap XML', () => {
  expect(buildSitemap(['/a?b=1&c=2'])).toContain(
    '<loc>https://skills.nelcota.com/a?b=1&amp;c=2</loc>',
  )
})

test('lets crawlers in and points them to the sitemap', () => {
  expect(buildRobots()).toBe(
    'User-agent: *\nAllow: /\n\nSitemap: https://skills.nelcota.com/sitemap.xml\n',
  )
})

test('llms.txt maps each skill to its page, install command and SKILL.md', () => {
  const llms = buildLlmsTxt([
    { name: 'email-writer', description: 'Writes short\n  billing emails.' },
  ])
  const lines = llms.split('\n')

  expect(lines[0]).toBe('# Nelcota Skills')
  expect(lines[2]).toStartWith('> ')
  expect(llms).toContain(
    '- [email-writer](https://skills.nelcota.com/skills/email-writer): Writes short billing emails. Instalar: `npx skills add Nelcota/NelcotaSkills --skill email-writer`',
  )
  expect(llms).toContain(
    '(https://raw.githubusercontent.com/Nelcota/NelcotaSkills/main/skills/email-writer/SKILL.md)',
  )
  expect(llms).toEndWith('\n')
})

test('llms.txt says when no skill is published', () => {
  const llms = buildLlmsTxt([])

  expect(llms).toContain('Nenhuma skill publicada ainda.')
  expect(llms).not.toContain('raw.githubusercontent.com')
})

test('titles the document after a failed route and keeps it out of search results', () => {
  expect(buildDocumentTitle([{ status: 'success' }])).toEqual([
    { title: 'Nelcota Skills · Skills para assistentes de IA' },
  ])
  expect(buildDocumentTitle([{ status: 'success' }, { status: 'notFound' }])).toContainEqual({
    title: 'Página não encontrada · Nelcota Skills',
  })
  expect(buildDocumentTitle([{ status: 'success', _notFound: true }])).toContainEqual({
    name: 'robots',
    content: 'noindex',
  })
  expect(buildDocumentTitle([{ status: 'success' }, { status: 'error' }])).toContainEqual({
    title: 'Não foi possível acessar · Nelcota Skills',
  })
})
