import { expect, test } from 'bun:test'

import { findNeighbors, foldChanges, slideDirection } from './skill.service'

const buildChanges = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    item: `Item ${index}`,
    before: 'Antes',
    after: 'Depois',
  }))

test('the skills go around at the ends of the list', () => {
  const skills = [{ name: 'a' }, { name: 'b' }, { name: 'c' }]

  expect(findNeighbors(skills, 'a')?.previous.name).toBe('c')
  expect(findNeighbors(skills, 'c')?.next.name).toBe('a')
  expect(findNeighbors(skills, 'missing')).toBeNull()
})

test('the slide follows the arrow that was pressed, at the ends of the list too', () => {
  expect(slideDirection(0, 1, 12)).toBe(1)
  expect(slideDirection(11, 0, 12)).toBe(1)
  expect(slideDirection(0, 11, 12)).toBe(-1)
  expect(slideDirection(8, 2, 12)).toBe(-1)
})

test('a long table opens with four rows and says how many are left', () => {
  const changes = buildChanges(8)

  expect(foldChanges(changes, false).rows).toHaveLength(4)
  expect(foldChanges(changes, false).hiddenCount).toBe(4)
  expect(foldChanges(changes, true).rows).toHaveLength(8)
  expect(foldChanges(buildChanges(5), false)).toEqual({ rows: buildChanges(5), hiddenCount: 0 })
})
