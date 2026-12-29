import { expect, test } from 'bun:test'

import {
  pageFrontmatterSchema,
  showcaseFrontmatterSchema,
  skillFrontmatterSchema,
} from './skill.schema'
import { validateFrontmatter } from './validate-frontmatter'

const skill = (header: string) => {
  return validateFrontmatter('SKILL.md', `---\n${header}\n---\nBody`, skillFrontmatterSchema)
}

test('a complete skill header is accepted and trimmed', () => {
  expect(skill('name: writer\ndescription: "  Writes emails "')).toEqual({
    ok: true,
    value: { data: { name: 'writer', description: 'Writes emails' }, body: 'Body' },
  })
})

test('each missing field gets a clear message', () => {
  expect(skill('other: 1')).toEqual({
    ok: false,
    issues: [
      { path: 'SKILL.md', message: 'name is required' },
      { path: 'SKILL.md', message: 'description is required' },
    ],
  })
})

test('a field left without a value is reported as missing', () => {
  expect(skill('name:\ndescription: d')).toEqual({
    ok: false,
    issues: [{ path: 'SKILL.md', message: 'name is required' }],
  })
})

test('a file without frontmatter or with an empty one fails', () => {
  expect(validateFrontmatter('SKILL.md', '# Title', skillFrontmatterSchema)).toEqual({
    ok: false,
    issues: [{ path: 'SKILL.md', message: 'missing or invalid YAML frontmatter' }],
  })
  expect(skill('').ok).toBe(false)
})

test('names follow the URL rules and the length limits', () => {
  expect(skill('name: Writer\ndescription: d').ok).toBe(false)
  expect(skill('name: my--skill\ndescription: d').ok).toBe(false)
  expect(skill(`name: ${'a'.repeat(64)}\ndescription: d`).ok).toBe(true)
  expect(skill(`name: ${'a'.repeat(65)}\ndescription: d`).ok).toBe(false)
  expect(skill(`name: a\ndescription: ${'d'.repeat(1025)}`).ok).toBe(false)
  expect(skill('name: 0\ndescription: d').ok).toBe(false)
})

test('a field that is not text says so instead of calling it missing', () => {
  expect(skill('name: 0\ndescription: [a, b]')).toEqual({
    ok: false,
    issues: [
      { path: 'SKILL.md', message: 'name must be text' },
      { path: 'SKILL.md', message: 'description must be text' },
    ],
  })
})

test('a showcase needs a title and the prompt that was run', () => {
  const text = '---\ntitle: Email\n---'

  expect(validateFrontmatter('showcase.md', text, showcaseFrontmatterSchema)).toEqual({
    ok: false,
    issues: [{ path: 'showcase.md', message: 'prompt is required' }],
  })
})

test('a finding needs a scene the site can draw and sides short enough for the dock', () => {
  const page = (finding: string) =>
    validateFrontmatter(
      'pagina.md',
      `---\nheadline: H\nsummary: S\nfinding: ${finding}\n---\n`,
      pageFrontmatterSchema,
    )

  expect(page('{ scene: align, item: I, before: miss, after: 0 miss }').ok).toBe(true)

  const broken = page('{ scene: nope, item: I, before: a side with too many words, after: ok }')

  if (broken.ok) throw new Error('should have failed')

  const [scene, before] = broken.issues.map((issue) => issue.message)

  expect(scene).toStartWith('finding.scene must be one of align')
  expect(before).toBe('finding.before must have at most 20 characters')
})
