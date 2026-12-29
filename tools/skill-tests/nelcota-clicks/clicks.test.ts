import { describe, expect, test } from 'bun:test'

import { findBrowser } from '#kit/browser.ts'

import { click, pageFile, TIMEOUT } from './run-clicks.ts'

const lineAbout = (output: string, name: string) =>
  output
    .split('\n')
    .find((line) => line.includes(JSON.stringify(name)) && !line.startsWith('PASS')) ?? ''

describe.skipIf(findBrowser(null) === null)('clicking everything', () => {
  const broken = click(pageFile('broken.html'))
  const right = click(pageFile('right.html'))

  test.each([
    ['Copy', 'in its own page a click on it does nothing'],
    ['Export', 'does nothing'],
    ['Print labels', 'does nothing'],
    ['Share', 'does nothing'],
    ['Refresh', 'the page throws: ReferenceError'],
    ['Details', 'the list never folds back'],
    ['Monthly plan', 'shows the hand cursor and does nothing'],
    ['Help', 'leads nowhere'],
    ['Cancel', 'leads nowhere'],
    ['Prices', 'there is no such part'],
    ['Terms', 'opens an error page (404)'],
    ['Pay now', 'div.veil is on top of it'],
    ['Order 3', 'does nothing'],
  ])(
    'names "%s": %s',
    async (name, problem) => {
      const { code, output } = await broken

      expect(code).toBe(1)
      expect(lineAbout(output, name)).toStartWith('FAIL')
      expect(lineAbout(output, name)).toContain(problem)
    },
    TIMEOUT,
  )

  test(
    'leaves what only a person can judge to a person',
    async () => {
      const { output } = await broken

      expect(lineAbout(output, 'Add a line')).toStartWith('LOOK')
      expect(lineAbout(output, 'Load again')).toStartWith('LOOK')
      expect(output).toContain('18 things tried: 1 answer, 13 do not, 4 to judge, 0 left')
    },
    TIMEOUT,
  )

  test(
    'finds nothing wrong on a page where everything answers',
    async () => {
      const { code, output } = await right

      expect(output).toStartWith('PASS')
      expect(output).toContain('21 things tried: 21 answer, 0 do not, 0 to judge, 0 left')
      expect(output).toContain('2 that lead to another site or program were not clicked')
      expect(code).toBe(0)
    },
    TIMEOUT,
  )
})

describe.skipIf(findBrowser(null) === null)('a page that moves', () => {
  test(
    'presses again when the page moves the button under the pointer',
    async () => {
      const { output } = await click(pageFile('moves.html'))

      expect(lineAbout(output, 'Report')).toContain('opens an error page (404)')
    },
    TIMEOUT,
  )
})
