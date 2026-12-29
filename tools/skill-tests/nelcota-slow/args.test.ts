import { expect, test } from 'bun:test'

import { parseArgs, parseStep } from '#skills/nelcota-slow/scripts/cli/args.ts'
import {
  isEmptyText,
  isLoadingText,
  newsIn,
  waitingSign,
  type Shown,
} from '#skills/nelcota-slow/scripts/cli/signs.ts'

const PAGE = 'http://localhost:5173/orders'
const SAVING = ['--save', '#save', '--made', '#notes li']

const shown = (lines: string[], busy: string[] = []): Shown => ({
  lines,
  busy,
  rows: [],
  panel: [],
  made: 0,
  save: '',
})

test('a step is read, and refused with how to write it', () => {
  expect(parseStep('type:[name=q]=gate')).toEqual({
    ok: true,
    value: { kind: 'type', selector: '[name=q]', value: 'gate' },
  })
  expect(parseStep('press:#x')).toMatchObject({ ok: false })
  expect(parseStep('type:#x')).toMatchObject({ ok: false })
})

test('an option says what it cannot work without', () => {
  const errorOf = (args: string[]) => parseArgs([PAGE, ...args], '/')

  expect(errorOf(['--search', '#q'])).toMatchObject({
    error: '--search needs --rows, the selector of the rows',
  })
  expect(errorOf(['--rows', 'li', '--open', '.'])).toMatchObject({
    error: '--open needs --panel, where the opened item is shown',
  })
  expect(errorOf(['--save', '#save'])).toMatchObject({
    error:
      '--save needs --made, the selector of what a save adds, or two saves would pass for one',
  })
  expect(errorOf(['--speed', '3'])).toMatchObject({ error: 'unknown option --speed' })
  expect(errorOf(['--start', 'node server.js'])).toMatchObject({
    ok: true,
    value: { start: 'node server.js' },
  })
  expect(parseArgs(['https://shop.example.com', '--start', 'x'], '/')).toMatchObject({
    ok: false,
  })
  expect(errorOf(SAVING)).toMatchObject({ ok: true, value: { save: '#save', presses: [] } })
})

test('what writes never runs on a site somebody uses', () => {
  const site = 'https://shop.example.com/orders'

  expect(parseArgs([site, ...SAVING], '/')).toMatchObject({ ok: false })
  expect(parseArgs([site, '--press', '#mark'], '/')).toMatchObject({ ok: false })
  expect(parseArgs([site, '--rows', 'li'], '/')).toMatchObject({ ok: true })
})

test('a wait, an empty list and a lost connection are told apart', () => {
  for (const text of ['Loading…', 'Carregando entregas…', 'Aguarde um momento', '...']) {
    expect(isLoadingText(text)).toBe(true)
  }

  for (const text of ['Nenhuma entrega encontrada', 'No orders found', 'No results']) {
    expect(isEmptyText(text)).toBe(true)
  }

  for (const text of [
    'Nenhuma conexão com a internet',
    'No network connection found',
    'Sem sinal',
  ]) {
    expect(isEmptyText(text)).toBe(false)
  }
})

test('news is what is new, and neither a wait nor the words the person typed', () => {
  const before = shown(['Orders'], ['div.logo'])

  expect(newsIn(shown(['Orders', 'Loading…', 'No orders found']), [before])).toBeNull()
  expect(
    newsIn(shown(['Orders', 'Gate closed (sending)']), [before], ['Gate closed']),
  ).toBeNull()
  expect(newsIn(shown(['Orders', 'Not saved']), [before])).toBe('Not saved')
})

test('an animation that was always there is not a sign of waiting', () => {
  const before = shown(['Orders'], ['div.logo'])

  expect(waitingSign(shown(['Orders'], ['div.logo']), [before])).toBeNull()
  expect(waitingSign(shown(['Orders'], ['div.logo', 'span.spinner']), [before])).toBe(
    'span.spinner',
  )
  expect(waitingSign(shown(['Orders', 'Loading…']), [before])).toBe('Loading…')
})
