import { expect, test } from 'bun:test'

import { judgeDrawer, tapOutsideX } from '#skills/nelcota-sidebar/scripts/measure-mobile.ts'
import {
  isForgotten,
  judgeReload,
  startsSlowly,
} from '#skills/nelcota-sidebar/scripts/measure-states.ts'

test('a reload that keeps the closed width on every frame passes', () => {
  expect(judgeReload(48, [48, 48, 48])).toBeNull()
})

test('a reload that forgets the state says so', () => {
  expect(judgeReload(48, [240, 240])).toContain('the state is forgotten: 240px instead of 48px')
})

test('a reload that paints open first and then closes is caught', () => {
  expect(judgeReload(48, [240, 180, 48])).toContain(
    'the first frames show 240px, then it moves to 48px',
  )
})

test('a reload with no frames reports the missing column', () => {
  expect(judgeReload(48, [])).toContain('did not come back')
})

test('a panel removed on close that stays absent after the reload kept its state', () => {
  expect(judgeReload(0, [])).toBeNull()
  expect(judgeReload(0, [280, 280])).toContain('the state is forgotten: 280px instead of 0px')
})

test('the curve is judged only on a normal frame', () => {
  expect(startsSlowly('34% at 31ms')).toBe(false)
  expect(startsSlowly('4% at 31ms')).toBe(true)
  expect(startsSlowly('4% at 90ms')).toBe(false)
  expect(startsSlowly('width did not change')).toBe(false)
})

const drawer = { isModal: true, hasFocus: true, expanded: 'true', smallest: 44, focusable: 9 }

test('a modal drawer with focus inside and big rows passes', () => {
  expect(judgeDrawer(drawer)).toEqual([])
})

test('every drawer problem is reported at once', () => {
  const found = judgeDrawer({
    ...drawer,
    isModal: false,
    hasFocus: false,
    expanded: 'false',
    smallest: 32,
  })

  expect(found).toHaveLength(4)
  expect(found[3]).toContain('tap targets are 32px tall')
})

test('a menu button without aria-expanded is reported when the drawer opens', () => {
  expect(judgeDrawer({ ...drawer, expanded: null })).toEqual([
    'the menu button has no aria-expanded attribute (expected "true" with the drawer open)',
  ])
})

test('a drawer whose rows are not found does not pass the tap check by default', () => {
  expect(judgeDrawer({ ...drawer, smallest: null })).toEqual([
    'no tap targets found in the drawer: pass --set targets=<selector of its rows>',
  ])
})

test('no dialog at all is one clear failure', () => {
  expect(judgeDrawer(null)).toEqual([
    'the menu button opened no dialog (mobile.md: a <dialog> opened with showModal())',
  ])
})

test('a tap outside the drawer lands in the free strip beside it', () => {
  expect(tapOutsideX({ left: 0, right: 300 }, 390)).toBe(345)
  expect(tapOutsideX({ left: 90, right: 390 }, 390)).toBe(45)
})

test('a drawer as wide as the screen leaves nowhere to tap outside it', () => {
  expect(tapOutsideX({ left: 0, right: 390 }, 390)).toBeNull()
  expect(tapOutsideX({ left: 0, right: 380 }, 390)).toBeNull()
})

test('only a forgotten state is tried again; a late first paint or a missing column is not', () => {
  expect(isForgotten(judgeReload(48, [240, 240]))).toBe(true)
  expect(isForgotten(judgeReload(48, [240, 48]))).toBe(false)
  expect(isForgotten(judgeReload(48, []))).toBe(false)
  expect(isForgotten(null)).toBe(false)
})
