import { afterEach, expect, test } from 'bun:test'

import { cleanup, render } from '@testing-library/react'

import { SKILL_ICONS } from '#contract'

import { SkillDrawing } from './skill-drawing'

afterEach(cleanup)

test('every icon a skill may have gets a drawing, hidden from screen readers', () => {
  for (const icon of SKILL_ICONS) {
    const { container, unmount } = render(<SkillDrawing icon={icon} />)
    const drawing = container.querySelector('svg')

    expect(drawing?.getAttribute('aria-hidden')).toBe('true')
    expect(drawing?.querySelector('[fill="var(--color-spot-tint)"]')).not.toBeNull()

    unmount()
  }
})
