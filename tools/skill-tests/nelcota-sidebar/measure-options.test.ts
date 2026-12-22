import { expect, test } from 'bun:test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import {
  readOptions,
  readSelectorFile,
  readViewport,
  readWait,
  splitSelectors,
  toUrl,
  type Files,
} from '#skills/nelcota-sidebar/scripts/measure-options.ts'

// An absolute folder on any system: D:/app only is one on Windows, so CI on Linux needs its own.
const APP_DIR = resolve('/app')

const PAGE_URL = pathToFileURL(resolve(APP_DIR, 'page.html')).href

const files: Files = {
  isFile: (path) => path.endsWith('.html'),
  absolute: (path) => resolve(APP_DIR, path),
}

const read = (args: string[]) => readOptions(args, files)

test('a page alone gets the defaults', () => {
  const { options } = read(['http://localhost:5173'])

  expect(options).toMatchObject({
    url: 'http://localhost:5173',
    toggle: null,
    menu: null,
    columns: ['.sidebar', '.rail', '.panel'],
    hasOwnColumns: false,
    viewport: { width: 1280, height: 800 },
    wait: 0,
    isRtl: false,
    isMap: false,
    shouldPersist: true,
    hasMobile: true,
  })
})

test('a mistyped flag stops the run instead of skipping its checks, even before the page', () => {
  expect(read(['page.html', '--togle', '#collapse']).error).toBe('unknown flag --togle')
  expect(read(['--togle', 'page.html']).error).toBe('unknown flag --togle')
  expect(read(['-v', 'page.html']).error).toBe('unknown flag -v')
  expect(read(['page.html', '-x']).error).toBe('unknown flag -x')
})

test('a flag that takes a value refuses a missing one', () => {
  expect(read(['page.html', '--toggle']).error).toBe('--toggle needs a value')
  expect(read(['page.html', '--toggle', '--rtl']).error).toBe('--toggle needs a value')
  expect(read(['page.html', '--toggle=']).error).toBe('--toggle needs a value')
})

test('supports --flag=value syntax alongside space-separated flags', () => {
  const { options } = read([
    'page.html',
    '--toggle=#btn',
    '--viewport=1440x900',
    '--set=icons=.nav > svg',
    '--wait=250',
  ])

  expect(options).toMatchObject({
    toggle: '#btn',
    viewport: { width: 1440, height: 900 },
    selectors: { icons: '.nav > svg' },
    wait: 250,
  })
})

test('switches take no value, so the next argument stays the page', () => {
  const { options } = read(['--rtl', 'page.html', '--no-persist', '--no-mobile', '--map'])

  expect(options).toMatchObject({
    url: PAGE_URL,
    isRtl: true,
    isMap: true,
    shouldPersist: false,
    hasMobile: false,
  })
})

test('repeated columns and selector overrides are all kept', () => {
  const { options } = read([
    'page.html',
    '--column',
    '.rail',
    '--column',
    '.panel',
    '--set',
    'icons=.item > svg',
    '--set',
    'shell = .layout',
  ])

  expect(options?.columns).toEqual(['.rail', '.panel'])
  expect(options?.hasOwnColumns).toBe(true)
  expect(options?.selectors).toEqual({
    columns: '.rail, .panel',
    icons: '.item > svg',
    shell: '.layout',
  })
})

test('the columns named with --column are the ones measured, unless set by hand', () => {
  expect(read(['page.html', '--column', '.pane']).options?.selectors['columns']).toBe('.pane')
  expect(
    read(['page.html', '--column', '.pane', '--set', 'columns=.pane, .rail']).options
      ?.selectors['columns'],
  ).toBe('.pane, .rail')
})

test('--set columns=... populates options.columns when --column is omitted', () => {
  const { options } = read([
    'page.html',
    '--set',
    'columns=:is(.rail, .side), [data-col="a,b"]',
  ])

  expect(options?.columns).toEqual([':is(.rail, .side)', '[data-col="a,b"]'])
  expect(options?.hasOwnColumns).toBe(true)
  expect(splitSelectors('.a, :is(.b, .c), [data-x="1,2"]')).toEqual([
    '.a',
    ':is(.b, .c)',
    '[data-x="1,2"]',
  ])
})

test('a --set without "=" is refused instead of cutting the key short', () => {
  expect(read(['page.html', '--set', 'icons']).error).toContain('--set takes <key>=<selector>')
  expect(read(['page.html', '--set', '=.x']).error).toContain('--set takes <key>=<selector>')
})

test('a --set with an empty selector is refused before it reaches the page', () => {
  expect(read(['page.html', '--set', 'columns=']).error).toBe(
    '--set columns= needs a selector after "="',
  )
  expect(read(['page.html', '--set', 'icons=  ']).error).toBe(
    '--set icons= needs a selector after "="',
  )
})

test('a selectors file that cannot be read or is not an object stops the run', () => {
  expect(
    readSelectorFile('nope.json', () => {
      throw new Error('ENOENT')
    }).error,
  ).toBe('--selectors: cannot read nope.json')
  expect(readSelectorFile('bad.json', () => '{ icons').error).toBe(
    '--selectors: bad.json is not a JSON object',
  )
  expect(readSelectorFile('list.json', () => '["x"]').error).toBe(
    '--selectors: list.json is not a JSON object',
  )
  expect(readSelectorFile('ok.json', () => '{"icons": ".i", "n": 1}').selectors).toEqual({
    icons: '.i',
  })
  expect(readSelectorFile('blank.json', () => '{"columns": " "}').error).toBe(
    '--selectors: "columns" in blank.json needs a selector',
  )
})

test('the page is required and only one is measured at a time', () => {
  expect(read([]).error).toBe('no page given')
  expect(read(['a.html', 'b.html']).error).toBe('one page at a time, got: a.html b.html')
})

test('a bad viewport or wait is refused', () => {
  expect(read(['page.html', '--viewport', '1280']).error).toContain('--viewport')
  expect(read(['page.html', '--wait', '-5']).error).toContain('--wait')
  expect(readViewport('390x844')).toEqual({ width: 390, height: 844 })
  expect(readViewport('0x0')).toBeNull()
  expect(readViewport('390x0')).toBeNull()
  expect(readViewport('390.5x844')).toBeNull()
  expect(readViewport('-390x844')).toBeNull()
  expect(readWait('abc')).toBeNull()
})

test('a file becomes a file URL and a bare host gets http', () => {
  expect(toUrl('page.html', files)).toBe(PAGE_URL)
  expect(toUrl('localhost:5173/inbox', files)).toBe('http://localhost:5173/inbox')
  expect(toUrl('https://example.com', files)).toBe('https://example.com')
})

test('a page file that is not on disk is said so, and a host with a page is still a URL', () => {
  const none: Files = { ...files, isFile: () => false }

  const errorOf = (page: string) => readOptions([page], none).error

  expect(errorOf('app/menu.html')).toContain('no such file')
  expect(errorOf('page.html')).toContain('no such file')
  expect(errorOf('./page.htm')).toContain('no such file')
  expect(errorOf('localhost:5173/menu.html')).toBeNull()
  expect(errorOf('example.com/menu.html')).toBeNull()
  expect(errorOf('http://localhost:5173/menu.html')).toBeNull()
})

test('a shortcut with an unknown modifier stops the run before the browser starts', () => {
  expect(read(['page.html', '--shortcut', 'Ctl+B']).error).toContain(
    '--shortcut: unknown modifier "Ctl"',
  )
  expect(read(['page.html', '--shortcut', 'ControlOrMeta+B']).options?.shortcut).toBe(
    'ControlOrMeta+B',
  )
})
