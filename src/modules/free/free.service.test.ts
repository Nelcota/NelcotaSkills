import { expect, test } from 'bun:test'

import { installText, listFreeSkills, splitAtSkill } from './free.service'

const COMMAND = 'npx skills add Nelcota/NelcotaSkills --skill nelcota-contrast'

test('only the free skills the page can show are offered', () => {
  const skills = [
    { name: 'nelcota-contrast', title: 'Texto legível', result: 'De 8 para 0', isFree: true },
    { name: 'nelcota-inkline', title: 'Nada torto', result: 'De 8 para 0', isFree: false },
    { name: 'nelcota-types', title: 'Tipos', result: 'De 8 para 0', isFree: true },
  ]

  expect(listFreeSkills(skills).map(({ title }) => title)).toEqual(['Texto legível'])
})

test('the assistant gets the command inside a request', () => {
  expect(installText('nelcota-contrast', false)).toBe(COMMAND)
  expect(installText('nelcota-contrast', true)).toBe(
    `Rode ${COMMAND} -y e me diga quando terminar.`,
  )
})

test('the skill option is set apart without losing any of the text', () => {
  const text = installText('nelcota-contrast', true)
  const { start, option, end } = splitAtSkill(text)

  expect(option).toBe('--skill nelcota-contrast')
  expect(start + option + end).toBe(text)
  expect(splitAtSkill('sem opção')).toEqual({ start: 'sem opção', option: '', end: '' })
})
