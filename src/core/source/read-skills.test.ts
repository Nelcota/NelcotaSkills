import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { readSkills } from './read-skills'

const fixtures = fileURLToPath(new URL('../__fixtures__', import.meta.url))

test('reads every valid skill sorted by name, with files and showcases', async () => {
  const result = await readSkills(join(fixtures, 'valid', 'skills'))

  if (!result.ok) throw new Error(JSON.stringify(result.issues))

  const [writer, plain] = result.value

  expect(result.value.map((skill) => skill.name)).toEqual(['email-writer', 'plain-skill'])
  expect(writer?.description).toBe('Escreve e-mails curtos e diretos.')
  expect(writer?.body.startsWith('# Email writer')).toBe(true)
  expect(writer?.files.map((file) => file.path)).toEqual([
    'scripts/run.ts.txt',
    'SKILL.md',
    'template.md',
  ])
  expect(plain?.showcases).toEqual([])
  expect(plain?.page).toBeNull()
})

test('showcase/<skill>/pagina.md gives the page its own words, category and real numbers', async () => {
  const result = await readSkills(join(fixtures, 'valid', 'skills'))

  if (!result.ok) throw new Error(JSON.stringify(result.issues))

  expect(result.value[0]?.page).toEqual({
    headline: 'Peça um e-mail. Ele já sai curto.',
    summary: 'Uma skill que ensina o agente a escrever e-mails curtos e diretos.',
    tagline: 'E-mails curtos',
    category: 'Textos',
    icon: 'document',
    isFeatured: false,
    finding: {
      scene: 'rewrite',
      item: 'A abertura',
      before: '40 palavras',
      after: '6 palavras',
    },
    audit: {
      columns: { item: 'Trecho', place: 'Onde', result: 'Tamanho' },
      rows: [{ item: 'Abertura', place: 'Linha 1', before: '40', after: '6' }],
      count: null,
    },
    highlight: { text: 'Curto.', value: '6 palavras', art: 'halo', sticker: null },
    news: { date: '2026-12-01', title: 'Mais curta', text: 'Corta a abertura.' },
  })
})

test('a showcase pairs the prompt with Markdown or image sides', async () => {
  const result = await readSkills(join(fixtures, 'valid', 'skills'))

  if (!result.ok) throw new Error(JSON.stringify(result.issues))

  expect(result.value[0]?.showcases).toMatchObject([
    {
      slug: 'cobranca',
      title: 'E-mail de cobrança',
      prompt: 'Escreva um e-mail cobrando a fatura de março.',
      after: {
        kind: 'markdown',
        file: 'depois.md',
        text: 'Oi, Ana. A fatura de março venceu ontem. Consegue pagar até sexta?',
      },
    },
    {
      slug: 'print',
      before: {
        kind: 'image',
        file: 'antes.png',
        extension: 'png',
        size: { width: 512, height: 512 },
      },
      after: {
        kind: 'image',
        file: 'depois.PNG',
        extension: 'png',
        size: { width: 512, height: 512 },
      },
    },
  ])
})

test('reports every broken skill with its path and a clear message', async () => {
  const result = await readSkills(join(fixtures, 'invalid', 'skills'))

  expect(result).toEqual({
    ok: false,
    issues: [
      {
        path: 'showcase/broken-showcase/sem-prompt/showcase.md',
        message: 'prompt is required',
      },
      {
        path: 'showcase/broken-showcase/sem-prompt/depois.gif',
        message: 'unsupported file type',
      },
      {
        path: 'showcase/broken-showcase/vazio/antes',
        message: 'needs exactly one antes.md, .png, .jpg, .webp or .webm',
      },
      {
        path: 'showcase/broken-showcase/vazio/depois',
        message: 'needs exactly one depois.md, .png, .jpg, .webp or .webm',
      },
      {
        path: 'showcase/broken-showcase/pagina.md',
        message: 'summary is required',
      },
      { path: 'skills/no-header/SKILL.md', message: 'missing or invalid YAML frontmatter' },
      { path: 'skills/no-skill-file/SKILL.md', message: 'SKILL.md is missing' },
      {
        path: 'skills/stray-showcase/showcase',
        message:
          'move it to showcase/stray-showcase, or the examples are installed with the skill',
      },
      {
        path: 'skills/wrong-name/SKILL.md',
        message: 'name "other-name" must match the folder name "wrong-name"',
      },
      { path: 'showcase/no-such-skill', message: 'has no skill folder' },
    ],
  })
})

test('an example mixing text and a picture is rejected, since one side would render empty', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nelcota-mixed-'))

  try {
    const skill = join(root, 'skills', 'mixed')
    const example = join(root, 'showcase', 'mixed', 'exemplo')

    await mkdir(skill, { recursive: true })
    await mkdir(example, { recursive: true })
    await writeFile(
      join(skill, 'SKILL.md'),
      '---\nname: mixed\ndescription: Mixed\n---\nbody\n',
    )
    await writeFile(join(example, 'showcase.md'), '---\ntitle: T\nprompt: P\n---\n')
    await writeFile(join(example, 'antes.md'), 'texto')
    await writeFile(join(example, 'depois.png'), new Uint8Array([0x89, 0x50, 0x4e, 0x47]))

    expect(await readSkills(join(root, 'skills'))).toEqual({
      ok: false,
      issues: [
        {
          path: 'showcase/mixed/exemplo',
          message: 'antes and depois must be the same kind: both text, pictures or recordings',
        },
      ],
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('a missing skills folder means an empty catalog', async () => {
  expect(await readSkills(join(fixtures, 'does-not-exist'))).toEqual({ ok: true, value: [] })
})

test('rejects invalid showcase folder slugs and ignores symlinked SKILL.md files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nelcota-sec-'))

  try {
    const outside = join(root, 'outside.md')

    await writeFile(outside, '---\nname: linked\ndescription: secret\n---\nbody\n')

    const linkedDir = join(root, 'skills', 'linked')

    await mkdir(linkedDir, { recursive: true })
    await symlink(outside, join(linkedDir, 'SKILL.md')).catch(() => null)

    const badSlugDir = join(root, 'showcase', 'valid-skill', 'Bad Slug!')

    await mkdir(badSlugDir, { recursive: true })
    await mkdir(join(root, 'skills', 'valid-skill'), { recursive: true })
    await writeFile(
      join(root, 'skills', 'valid-skill', 'SKILL.md'),
      '---\nname: valid-skill\ndescription: Valid\n---\nbody\n',
    )

    const result = await readSkills(join(root, 'skills'))

    expect(result.ok).toBe(false)

    if (!result.ok) {
      expect(result.issues).toContainEqual({
        path: 'showcase/valid-skill/Bad Slug!',
        message: 'folder name must use lowercase letters, digits and hyphens',
      })
      expect(result.issues).toContainEqual({
        path: 'skills/linked/SKILL.md',
        message: 'SKILL.md is missing',
      })
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
