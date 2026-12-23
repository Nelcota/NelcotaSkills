// End to end: a screen where everything works and the same one with a defect in each action, used in a real
// Chromium. Skipped without a browser.

import { describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findBrowser } from '#skills/nelcota-complete/scripts/kit/browser.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-complete/scripts/hands.ts', import.meta.url),
)
const FIXTURES = fileURLToPath(new URL('fixtures/', import.meta.url))
const BROWSER_TIMEOUT = 120_000

const ROWS = ['--rows', '#list tr']
const REMOVE = [...ROWS, '--remove', '.delete']
const DIALOG = [
  ...REMOVE,
  '--do',
  'select:#mode=dialog',
  '--confirm',
  '#yes',
  '--refuse',
  '#no',
]
const UNDO = [...REMOVE, '--do', 'select:#mode=undo', '--undo', '#undo']

const EVERYTHING = [
  ...REMOVE,
  '--all',
  '#all',
  '--count',
  '#count',
  '--search',
  '#search',
  '--bulk',
  '#archive',
  '--form',
  '#new -> #editor -> #cancel',
  '--edit',
  '.edit -> #editor -> #save',
]

const FIXED = [
  ...['Rice', 'Beans'].flatMap((name) => [
    '--seed',
    `type:#name=${name}`,
    '--seed',
    'click:#add',
  ]),
  '--rows',
  '#list li',
  '--form',
  '#name -> #form -> #cancel',
  '--edit',
  '.edit -> #form -> #add',
  '--remove',
  '.delete',
]

const run = (page: string, options: string[]) =>
  new Promise<{ code: number | null; lines: string[] }>((resolve) => {
    const child = spawn(process.execPath, [CLI, join(FIXTURES, page), ...options])
    let output = ''

    child.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString()
    })
    child.once('close', (code) => resolve({ code, lines: output.trim().split('\n') }))
  })

const failures = (lines: string[]) =>
  lines.filter((line) => line.startsWith('FAIL')).map((line) => line.slice(8))

describe.skipIf(findBrowser(null) === null)('nelcota-complete in a real browser', () => {
  test.concurrent(
    'passes a screen where every button does what it promises',
    async () => {
      const { code, lines } = await run('works.html', EVERYTHING)

      expect(failures(lines)).toEqual([])
      expect(lines).toHaveLength(7)
      expect(code).toBe(0)
    },
    BROWSER_TIMEOUT,
  )

  test.concurrent(
    'names what a person would see go wrong in each action',
    async () => {
      const { code, lines } = await run('breaks.html', EVERYTHING)

      expect(code).toBe(1)
      expect(failures(lines)).toEqual([
        'select all ticks every row, and unticks them: one press ticks 1 of 6 rows',
        'a search that finds nothing says so, and can be cleared: the list goes empty and nothing says that the search found nothing',
        'cancelling #editor (#new) keeps nothing: opened again, it still has what was typed before cancelling',
        'editing opens what is saved, and keeps it: saved with nothing changed, "Chair A 10.50 Active EditDelete" is not the same after a reload',
        'the action on two ticked rows changes those two: two rows were ticked and 1 changed: "Chair A 10.50 Active EditDelete"; the page says nothing',
        'deleting asks first or can be undone, and deletes one row: one click deletes for good: the page does not ask, and no undo is on the screen (if there is one, pass it with --undo)',
      ])
    },
    BROWSER_TIMEOUT,
  )
})

describe.skipIf(findBrowser(null) === null)(
  'nelcota-complete with the other ways a screen works',
  () => {
    test.concurrent(
      'takes a form that is always on the page, in an app that starts empty',
      async () => {
        const { lines } = await run('starts-empty.html', FIXED)

        expect(failures(lines)).toEqual([])
        expect(lines.filter((line) => line.startsWith('PASS'))).toHaveLength(4)
      },
      BROWSER_TIMEOUT,
    )

    test.concurrent(
      'answers the dialog of the page, and sees a "no" that deletes anyway',
      async () => {
        const [works, breaks] = await Promise.all([
          run('works.html', DIALOG),
          run('breaks.html', DIALOG),
        ])

        expect(works.code).toBe(0)
        expect(failures(breaks.lines).join('\n')).toContain(
          'answering no still deletes "Chair A',
        )
      },
      BROWSER_TIMEOUT,
    )

    test.concurrent(
      'accepts an undo in place of a question, and shows why a row did not go',
      async () => {
        const [undone, refused] = await Promise.all([
          run('works.html', UNDO),
          run('works.html', [...REMOVE, '--do', 'select:#mode=refused']),
        ])

        expect(failures(undone.lines)).toEqual([])
        expect(failures(refused.lines).join('\n')).toContain(
          'the page says: Already sold: archive it instead',
        )
      },
      BROWSER_TIMEOUT,
    )
  },
)

describe.skipIf(findBrowser(null) === null)('nelcota-complete with little to go on', () => {
  test.concurrent(
    'gives the action on many the value it needs, and says when it did nothing',
    async () => {
      const tag = [...ROWS, '--bulk', '#put-tag']
      const [given, missing] = await Promise.all([
        run('works.html', [...tag, '--pick', 'type:#tag=Urgent']),
        run('works.html', tag),
      ])

      expect(failures(given.lines)).toEqual([])
      expect(failures(missing.lines).join('\n')).toContain(
        'nothing changed in the two ticked rows',
      )
    },
    BROWSER_TIMEOUT,
  )
})

describe.skipIf(findBrowser(null) === null)('nelcota-complete with an option missing', () => {
  test.concurrent(
    'says that the list did not come back after a reload, and how to bring it',
    async () => {
      const { lines } = await run('starts-empty.html', [
        '--seed',
        'type:#name=Rice',
        '--seed',
        'click:#add',
        '--seed',
        'click:#show',
        '--rows',
        '.shown li',
        '--edit',
        '.edit -> #form -> #add',
      ])

      expect(failures(lines).join('\n')).toContain('needs --do to come back to the list')
    },
    BROWSER_TIMEOUT,
  )

  test.concurrent(
    'says which selector found nothing, and which uses were not tried',
    async () => {
      const [wrong, bare] = await Promise.all([
        run('works.html', ['--rows', '#nope li']),
        run('works.html', ROWS),
      ])

      expect(wrong.lines).toEqual([
        'FAIL    the page loads without errors: nothing visible matches --rows #nope li',
      ])
      expect(bare.lines.filter((line) => line.startsWith('skipped'))).toHaveLength(6)
      expect(bare.code).toBe(0)
    },
    BROWSER_TIMEOUT,
  )
})
