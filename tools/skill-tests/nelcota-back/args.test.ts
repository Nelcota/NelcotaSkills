import { expect, test } from 'bun:test'

import { parseArgs, parseOverlay, parseStep } from '#skills/nelcota-back/scripts/cli/args.ts'
import { missOf, unknownUrls } from '#skills/nelcota-back/scripts/cli/compare.ts'
import type { Shown } from '#skills/nelcota-back/scripts/cli/tab.ts'

const PAGE = 'http://localhost:5173/orders'

const shown = (fields: Partial<Shown>): Shown => ({
  url: PAGE,
  controls: [],
  lines: [],
  scroll: 0,
  ...fields,
})

test('a step keeps the equals sign of its own selector', () => {
  expect(parseStep('type:[name=q]=chair')).toEqual({
    ok: true,
    value: { kind: 'type', selector: '[name=q]', value: 'chair' },
  })
  expect(parseStep('click:#tab-new')).toEqual({
    ok: true,
    value: { kind: 'click', selector: '#tab-new' },
  })
})

test('a step or an overlay written wrong is refused with how to write it', () => {
  expect(parseStep('press:#x')).toMatchObject({ ok: false })
  expect(parseStep('type:#search')).toMatchObject({ ok: false })
  expect(parseOverlay('#open -> #panel')).toMatchObject({ ok: false })
  expect(parseOverlay('#open -> #panel -> #close')).toEqual({
    ok: true,
    value: { opener: '#open', panel: '#panel', closer: '#close' },
  })
})

test('a page that is not there, an unknown option and a second page stop before the browser', () => {
  expect(parseArgs(['nope.html'], '/')).toMatchObject({ ok: false })
  expect(parseArgs([PAGE, '--opem', 'a'], '/')).toMatchObject({ ok: false })
  expect(parseArgs([PAGE, '--open'], '/')).toMatchObject({ ok: false })
  expect(parseArgs([PAGE, 'other'], '/')).toMatchObject({ ok: false })
  expect(parseArgs([PAGE, '--open', '#orders a'], '/')).toMatchObject({
    ok: true,
    value: { url: PAGE, open: '#orders a', more: null },
  })
})

test('a field that came back over a list that did not is still a miss', () => {
  const before = shown({ controls: ['status = paid'], lines: ['Chair 2'] })

  expect(missOf(before, before)).toBeNull()
  expect(missOf(before, shown({ controls: ['status = paid'], lines: ['Table 1'] }))).toBe(
    'content "Chair 2" became "Table 1"',
  )
})

test('only a value picked from a list is tried with an unknown one', () => {
  const urls = unknownUrls(`${PAGE}?q=chair&status=paid`, ['paid'])

  expect(urls).toEqual([
    {
      name: 'status',
      wrong: `${PAGE}?q=chair&status=not-a-value`,
      without: `${PAGE}?q=chair`,
    },
  ])
})
