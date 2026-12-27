import { expect, test } from 'bun:test'

import {
  codeExcerpt,
  hasMotion,
  isTall,
  nextShowcase,
  toShowcaseView,
  typedLength,
  typingDuration,
} from './showcase.service'

const tools = {
  renderMarkdown: (text: string) => `<p>${text}</p>`,
}

/** The files a picture is published as, at the given widths. */
const scaled = (stem: string, widths: number[]) =>
  widths.map((width) => ({ path: `showcase/writer/${stem}.${width}.webp`, width }))

const copied = (path: string) => [{ path: `showcase/writer/${path}`, width: null }]

const view = toShowcaseView(
  {
    slug: 'print',
    title: 'Tela',
    prompt: 'Refaça',
    caption: null,
    before: {
      kind: 'image',
      file: 'antes.png',
      size: { width: 2560, height: 1600 },
      files: scaled('print/antes.abc', [640, 1280, 1920, 2560]),
    },
    after: { kind: 'markdown', file: 'depois.md', text: 'Pronto' },
  },
  tools,
)

test('images offer every width, fall back to 1280, and Markdown keeps its source', () => {
  expect(view.before).toEqual({
    kind: 'image',
    src: '/showcase/writer/print/antes.abc.1280.webp',
    srcSet: [640, 1280, 1920, 2560]
      .map((width) => `/showcase/writer/print/antes.abc.${width}.webp ${width}w`)
      .join(', '),
    size: { width: 2560, height: 1600 },
  })
  expect(view.after).toEqual({ kind: 'markdown', html: '<p>Pronto</p>', text: 'Pronto' })
})

test('only the after side, which types itself in, carries the Markdown source', () => {
  const text = toShowcaseView(
    {
      slug: 'texto',
      title: 'Texto',
      prompt: 'Escreva',
      caption: null,
      before: { kind: 'markdown', file: 'antes.md', text: 'Antes' },
      after: { kind: 'markdown', file: 'depois.md', text: 'Depois' },
    },
    tools,
  )

  expect(text.before).toEqual({ kind: 'markdown', html: '<p>Antes</p>', text: null })
  expect(text.after).toEqual({ kind: 'markdown', html: '<p>Depois</p>', text: 'Depois' })
})

test('only the after side, which types itself in, carries the Markdown source', () => {
  const text = toShowcaseView(
    {
      slug: 'texto',
      title: 'Texto',
      prompt: 'Escreva',
      caption: null,
      before: { kind: 'markdown', file: 'antes.md', text: 'Antes' },
      after: { kind: 'markdown', file: 'depois.md', text: 'Depois' },
    },
    tools,
  )

  expect(text.before).toEqual({ kind: 'markdown', html: '<p>Antes</p>', text: null })
  expect(text.after).toEqual({ kind: 'markdown', html: '<p>Depois</p>', text: 'Depois' })
})

test('typing speed is steady for short text and capped for long text', () => {
  expect(typingDuration(100)).toBe(1400)
  expect(typingDuration(10_000)).toBe(2800)
  expect(typingDuration(0)).toBe(0)
  expect(typingDuration(Number.NaN)).toBe(0)
})

test('typed length grows from zero to the full text', () => {
  expect(typedLength(100, 0)).toBe(0)
  expect(typedLength(100, -5)).toBe(0)
  expect(typedLength(100, 700)).toBe(50)
  expect(typedLength(100, 1400)).toBe(100)
  expect(typedLength(100, 99_999)).toBe(100)
  expect(typedLength(0, 10)).toBe(0)
})

test('a .webm side becomes a video at its public path', () => {
  const recorded = toShowcaseView(
    {
      slug: 'gravado',
      title: 'Recolhendo',
      prompt: 'Refaça',
      caption: null,
      before: {
        kind: 'image',
        file: 'antes.webm',
        size: { width: 1280, height: 800 },
        files: copied('gravado/antes.abc.webm'),
      },
      after: {
        kind: 'image',
        file: 'depois.webm',
        size: null,
        files: copied('gravado/depois.def.webm'),
      },
    },
    tools,
  )

  expect(recorded.before).toEqual({
    kind: 'video',
    src: '/showcase/writer/gravado/antes.abc.webm',
    size: { width: 1280, height: 800 },
  })
  expect(recorded.after).toEqual({
    kind: 'video',
    src: '/showcase/writer/gravado/depois.def.webm',
    size: null,
  })
})

test('the panel needs a pause with several examples or with a recording that loops', () => {
  const recording = toShowcaseView(
    {
      slug: 'gravacao',
      title: 'Gravação',
      prompt: 'Anime',
      caption: null,
      before: { kind: 'image', file: 'antes.webm', size: null, files: copied('a.webm') },
      after: { kind: 'image', file: 'depois.webm', size: null, files: copied('b.webm') },
    },
    tools,
  )

  expect(hasMotion([view])).toBe(false)
  expect(hasMotion([])).toBe(false)
  expect(hasMotion([recording])).toBe(true)
  expect(hasMotion([view, view])).toBe(true)
})

test('a picture with one file, or of unknown size, has no srcset', () => {
  const single = toShowcaseView(
    {
      slug: 'celular',
      title: 'Celular',
      prompt: 'Refaça',
      caption: null,
      before: {
        kind: 'image',
        file: 'antes.png',
        size: null,
        files: copied('c/antes.abc.png'),
      },
      after: {
        kind: 'image',
        file: 'depois.png',
        size: { width: 780, height: 820 },
        files: scaled('c/depois.def', [780]),
      },
    },
    tools,
  )

  expect(single.before).toMatchObject({ src: '/showcase/writer/c/antes.abc.png', srcSet: null })
  expect(single.after).toMatchObject({
    src: '/showcase/writer/c/depois.def.780.webp',
    srcSet: null,
  })
})

test('the next example follows the current one and wraps to the first', () => {
  const recordingView = { ...view, slug: 'outro' }

  expect(nextShowcase([view, recordingView], 0)).toBe(recordingView)
  expect(nextShowcase([view, recordingView], 1)).toBe(view)
  expect(nextShowcase([view], 0)).toBeNull()
  expect(nextShowcase([], 0)).toBeNull()
})

test('only a picture taller than wide counts as a phone screen', () => {
  expect(isTall({ width: 390, height: 844 })).toBe(true)
  expect(isTall({ width: 1280, height: 800 })).toBe(false)
  expect(isTall(null)).toBe(false)
})

const DIFF = [
  'O que mudou:',
  '',
  '```diff',
  'src/relatorio.ts',
  '-const total = 0',
  '+const total = somar(pedidos)',
  ' ...',
  '',
  '+  return total',
  '+}',
  '+// fora do espaço',
  '```',
].join('\n')

test('a code excerpt keeps the first lines worth reading, without the removed ones', () => {
  expect(codeExcerpt(DIFF)).toEqual([
    { text: 'src/relatorio.ts', isAdded: false },
    { text: 'const total = somar(pedidos)', isAdded: true },
    { text: '  return total', isAdded: true },
    { text: '}', isAdded: true },
  ])
  expect(codeExcerpt('Só uma resposta, sem código.')).toEqual([])
})
