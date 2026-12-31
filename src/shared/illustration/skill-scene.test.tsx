import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

import { SkillScene } from './skill-scene'
import { useScene } from './use-scene'

const LABELS = { before: 'Antes', after: 'Depois da skill' }

const Stage = ({ name }: { name: string }) => {
  const { place, step, isBroken, play, hover } = useScene()

  return (
    <>
      <output>{step}</output>

      <SkillScene
        name={name}
        labels={LABELS}
        result="De 8 para 0"
        isBroken={isBroken}
        place={place}
        onPlay={play}
        onHover={hover}
      />
    </>
  )
}

/** The scene waits until it is on the screen: here it always is. */
class Seen extends IntersectionObserver {
  readonly #tell: IntersectionObserverCallback

  constructor(tell: IntersectionObserverCallback) {
    super(tell)

    this.#tell = tell
  }

  override observe(target: Element) {
    const bounds = target.getBoundingClientRect()

    this.#tell(
      [
        {
          target,
          isIntersecting: true,
          intersectionRatio: 1,
          time: 0,
          rootBounds: null,
          boundingClientRect: bounds,
          intersectionRect: bounds,
        },
      ],
      this,
    )
  }
}

const original = globalThis.IntersectionObserver

beforeEach(() => {
  globalThis.IntersectionObserver = Seen
})

afterEach(() => {
  cleanup()

  globalThis.IntersectionObserver = original
})

const isBroken = () => document.querySelector('.scene')?.getAttribute('data-broken')

test('goes through the steps, says the result, and plays again on a press', async () => {
  render(<Stage name="nelcota-contrast" />)

  expect(isBroken()).toBe('true')

  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('3'), {
    timeout: 4500,
  })

  expect(isBroken()).toBe('false')
  expect(screen.getByRole('button').textContent).toContain('Depois da skill: De 8 para 0')

  fireEvent.click(screen.getByRole('button'))

  expect(isBroken()).toBe('true')
})

test('who asks for less motion sees it already right', () => {
  const calm = spyOn(globalThis, 'matchMedia').mockReturnValue(
    new Proxy(matchMedia('all'), { get: (_, key) => key === 'matches' }),
  )

  render(<Stage name="nelcota-contrast" />)

  expect(isBroken()).toBe('false')

  calm.mockRestore()
})

test('a skill with no scene shows nothing', () => {
  render(<Stage name="another-skill" />)

  expect(screen.queryByRole('button')).toBeNull()
})
