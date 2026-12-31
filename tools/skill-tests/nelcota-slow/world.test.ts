import { describe, expect, test } from 'bun:test'

import type { Asked } from '#skills/nelcota-slow/scripts/cli/network.ts'
import { hasAsked } from '#skills/nelcota-slow/scripts/cli/world.ts'

const ASKED: Asked[] = []

describe('hasAsked', () => {
  test('waits for a request that leaves after the screen changed', async () => {
    let reads = 0

    const touched = () => {
      reads += 1

      return Array.from<Asked>({ length: reads > 3 ? 1 : 0 })
    }

    expect(await hasAsked({ network: { touched } })).toBe(true)
  })

  test('gives up when nothing is asked', async () => {
    expect(await hasAsked({ network: { touched: () => ASKED } })).toBe(false)
  })
})
