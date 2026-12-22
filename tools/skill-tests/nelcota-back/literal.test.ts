// Values written into page code: nothing that could end a script or a line stays bare, and the value is unchanged.

import { expect, test } from 'bun:test'

import { literal } from '#skills/nelcota-back/scripts/cli/literal.ts'

test('a selector or a value reads back as it was, with no loose character', () => {
  const values = [
    '#list > a',
    '</script><script>',
    'a\u2028b\u2029c',
    `"quoted" \\ 'text'`,
    'José 😀',
  ]

  for (const value of values) {
    expect(literal(value)).not.toMatch(/[<>\u2028\u2029]/)
    expect(JSON.parse(literal(value))).toBe(value)
  }
})
