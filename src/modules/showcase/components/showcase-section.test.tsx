import { afterEach, expect, test } from 'bun:test'

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import type { ShowcaseView } from '../showcase.types'
import { ShowcaseSection } from './showcase-section'

const TEXT: ShowcaseView = {
  slug: 'cobranca',
  title: 'E-mail de cobrança',
  prompt: 'Escreva um e-mail cobrando a fatura.',
  caption: null,
  before: { kind: 'markdown', html: '<p>Prezado cliente</p>', text: null },
  after: { kind: 'markdown', html: '<p>Oi, Ana.</p>', text: 'Oi, Ana.' },
}

const IMAGES: ShowcaseView = {
  slug: 'tela',
  title: 'Tela de login',
  prompt: 'Refaça a tela.',
  caption: 'Os campos ficaram na mesma linha.',
  before: {
    kind: 'image',
    src: '/showcase/a/tela/antes.1280.webp',
    srcSet: '/showcase/a/tela/antes.1280.webp 1280w, /showcase/a/tela/antes.2560.webp 2560w',
    size: { width: 2560, height: 1600 },
  },
  after: { kind: 'image', src: '/showcase/a/tela/depois.png', srcSet: null, size: null },
}

afterEach(cleanup)

test('the request and both answers are shown, the one with the skill marked', () => {
  render(<ShowcaseSection showcases={[TEXT]} />)

  expect(screen.getByText('O pedido').closest('figure')?.textContent).toContain(
    'Escreva um e-mail cobrando a fatura.',
  )
  expect(screen.getByRole('figure', { name: 'Sem a skill' }).textContent).toContain(
    'Prezado cliente',
  )
  expect(screen.getByRole('figure', { name: 'Com a skill' })).toBeDefined()
})

test('both results show at once, with nothing to toggle', () => {
  render(<ShowcaseSection showcases={[TEXT]} />)

  expect(screen.getByRole('figure', { name: 'Sem a skill' }).className).not.toContain('hidden')
  expect(screen.getByRole('figure', { name: 'Com a skill' }).className).not.toContain('hidden')
  expect(screen.queryByRole('button', { name: 'Sem a skill' })).toBeNull()
})

test('a picture opens large on the page and flips between both results', async () => {
  const user = userEvent.setup()

  render(<ShowcaseSection showcases={[TEXT, IMAGES]} />)
  await user.click(screen.getByRole('button', { name: 'Tela de login' }))

  expect(screen.getByAltText('Resultado sem a skill: Tela de login')).toBeDefined()

  await user.click(
    screen.getByRole('button', { name: 'Ampliar: Resultado com a skill: Tela de login' }),
  )

  const viewer = screen.getByRole('dialog', { name: 'Tela de login' })

  const shown = () => viewer.querySelector('img')?.getAttribute('alt')

  expect(shown()).toBe('Resultado com a skill: Tela de login')

  await user.click(within(viewer).getByRole('button', { name: 'Sem a skill' }))

  expect(shown()).toBe('Resultado sem a skill: Tela de login')

  await user.keyboard('{ArrowRight}')

  expect(shown()).toBe('Resultado com a skill: Tela de login')

  await user.click(within(viewer).getByRole('button', { name: 'Fechar' }))

  expect(viewer.hasAttribute('open')).toBe(false)
})

const SIZED: ShowcaseView = {
  ...IMAGES,
  after: {
    kind: 'image',
    src: '/showcase/a/tela/depois.png',
    srcSet: null,
    size: { width: 2560, height: 1600 },
  },
}

test('two wide pictures of known size share one slider, moved by the line between them', () => {
  render(<ShowcaseSection showcases={[SIZED]} />)

  const before = screen.getByAltText('Resultado sem a skill: Tela de login')
  const slider = screen.getByRole('slider', { name: 'Quanto mostrar do resultado sem a skill' })

  expect(before.style.clipPath).toBe('inset(0 50% 0 0)')

  fireEvent.change(slider, { target: { value: '80' } })

  expect(before.style.clipPath).toBe('inset(0 20% 0 0)')
  expect(screen.getByText('Os campos ficaram na mesma linha.')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Ampliar' })).toBeDefined()
})

test('without showcases the section renders nothing', () => {
  const { container } = render(<ShowcaseSection showcases={[]} />)

  expect(container.innerHTML).toBe('')
})

const progressOf = (title: string) => {
  const bar = screen.getByRole('button', { name: title }).querySelector('span[aria-hidden]')

  if (bar === null) throw new Error(`no progress on ${title}`)

  return bar
}

test('examples take turns on their own and loop back to the first', () => {
  render(<ShowcaseSection showcases={[TEXT, IMAGES]} />)

  fireEvent.animationEnd(progressOf('E-mail de cobrança'))

  expect(
    screen.getByRole('button', { name: 'Tela de login' }).getAttribute('aria-pressed'),
  ).toBe('true')

  expect(screen.getAllByText('O pedido')).toHaveLength(1)

  fireEvent.animationEnd(progressOf('Tela de login'))

  expect(
    screen.getByRole('button', { name: 'E-mail de cobrança' }).getAttribute('aria-pressed'),
  ).toBe('true')
})

test('pausing holds the timer until the visitor resumes', async () => {
  render(<ShowcaseSection showcases={[TEXT, IMAGES]} />)

  await userEvent.click(screen.getByRole('button', { name: 'Pausar' }))

  expect(
    progressOf('E-mail de cobrança').classList.contains('[animation-play-state:paused]'),
  ).toBe(true)

  await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))

  expect(
    progressOf('E-mail de cobrança').classList.contains('[animation-play-state:paused]'),
  ).toBe(false)
})

test('a single example has no timer and no controls', () => {
  render(<ShowcaseSection showcases={[IMAGES]} />)

  expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Tela de login' })).toBeNull()
})

const VIDEOS: ShowcaseView = {
  slug: 'gravado',
  title: 'Recolhendo a sidebar',
  prompt: 'Faça a sidebar recolher.',
  caption: null,
  before: {
    kind: 'video',
    src: '/showcase/a/gravado/antes.webm',
    size: { width: 1280, height: 800 },
  },
  after: {
    kind: 'video',
    src: '/showcase/a/gravado/depois.webm',
    size: { width: 1280, height: 800 },
  },
}

test('pictures keep their box from the start, sized by the file when it is known', () => {
  render(<ShowcaseSection showcases={[IMAGES]} />)

  const pictureOf = (name: string) => screen.getByRole('figure', { name }).querySelector('img')

  const before = pictureOf('Sem a skill')

  expect([before?.getAttribute('width'), before?.getAttribute('height')]).toEqual([
    '2560',
    '1600',
  ])
  expect(pictureOf('Com a skill')?.hasAttribute('width')).toBe(false)
})

test('recordings keep their box, load only their first frame and follow the pause', async () => {
  render(<ShowcaseSection showcases={[VIDEOS, TEXT]} />)

  const video = screen.getByLabelText('Resultado com a skill: Recolhendo a sidebar')

  if (!(video instanceof HTMLVideoElement)) throw new Error('not a video')

  expect([video.getAttribute('width'), video.getAttribute('height')]).toEqual(['1280', '800'])
  expect(video.preload).toBe('metadata')

  await userEvent.click(screen.getByRole('button', { name: 'Pausar' }))

  expect(video.paused).toBe(true)
})

test('a recording that leaves with its example lets go of its file', async () => {
  render(<ShowcaseSection showcases={[VIDEOS, TEXT]} />)

  const video = screen.getByLabelText('Resultado sem a skill: Recolhendo a sidebar')

  await userEvent.click(screen.getByRole('button', { name: 'E-mail de cobrança' }))
  await Promise.resolve()

  expect(video.isConnected).toBe(false)
  expect(video.hasAttribute('src')).toBe(false)
})

test('screenshots offer their widths, and the next example loads ahead, hidden', async () => {
  const user = userEvent.setup()

  const { container } = render(<ShowcaseSection showcases={[TEXT, IMAGES]} />)
  const ahead = container.querySelector('img[hidden]')

  expect(ahead?.getAttribute('srcset')).toContain('antes.2560.webp 2560w')
  expect(ahead?.getAttribute('fetchpriority')).toBe('low')

  await user.click(screen.getByRole('button', { name: 'Tela de login' }))

  const tile = screen.getByAltText('Resultado sem a skill: Tela de login')

  expect(tile.getAttribute('srcset')).toContain('antes.1280.webp 1280w')
  expect(tile.getAttribute('sizes')).toBe('(min-width: 80rem) 40rem, 100vw')
  expect(container.querySelector('img[hidden]')).toBeNull()
})
