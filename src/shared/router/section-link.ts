import { linkOptions } from '@tanstack/react-router'

/** The sections of the home page that other pages link to. */
export type HomeSection = 'antes-e-depois' | 'skills' | 'como-usar' | 'duvidas'

/** A link to a section of the home page, marked current while the address names that section. */
export const sectionLink = (section: HomeSection) => {
  return linkOptions({ to: '/', hash: section, activeOptions: { includeHash: true } })
}
