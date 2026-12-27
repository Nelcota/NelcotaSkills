import { afterAll, expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { findKitDrift, planKitCopies, unusedKitCopies } from './kit'

const root = await mkdtemp(join(tmpdir(), 'kit-'))

afterAll(() => rm(root, { recursive: true, force: true }))

const setUp = async (name: string) => {
  const kit = join(root, name, 'kit')
  const skills = join(root, name, 'skills')

  await mkdir(kit, { recursive: true })
  await writeFile(join(kit, 'result.ts'), 'export const ok = 1\n')
  await writeFile(join(kit, 'result.test.ts'), 'test\n')
  await writeFile(join(kit, 'cdp.ts'), "import { ok } from './result.ts'\n")
  await writeFile(join(kit, 'browser.ts'), "import { ok } from './result.ts'\n")
  await mkdir(join(skills, 'uses-kit', 'scripts', 'kit'), { recursive: true })
  await writeFile(
    join(skills, 'uses-kit', 'scripts', 'run.ts'),
    "import { ok } from './kit/result.ts'\n",
  )
  await mkdir(join(skills, 'plain', 'scripts'), { recursive: true })

  return { kit, skills }
}

test('only skills with a scripts/kit/ folder get a copy, and tests stay out', async () => {
  const { kit, skills } = await setUp('plan')
  const copies = await planKitCopies(kit, skills)

  expect(copies.map((copy) => `${copy.skill}/${copy.file}`)).toEqual(['uses-kit/result.ts'])
  expect(copies[0]?.expected).toEndWith('export const ok = 1\n')
  expect(copies[0]?.expected).toStartWith('// Copied from kit/result.ts')
})

test('a missing, edited or stray copy is reported until sync:kit runs', async () => {
  const { kit, skills } = await setUp('drift')
  const folder = join(skills, 'uses-kit', 'scripts', 'kit')

  expect((await findKitDrift(kit, skills)).map((issue) => issue.path)).toEqual([
    'skills/uses-kit/scripts/kit/result.ts',
  ])

  const [copy] = await planKitCopies(kit, skills)

  await writeFile(join(folder, 'result.ts'), copy?.expected ?? '')
  await writeFile(join(folder, 'extra.ts'), 'export {}\n')

  const issues = await findKitDrift(kit, skills)

  expect(issues.map((issue) => issue.path)).toEqual(['skills/uses-kit/scripts/kit/extra.ts'])
})

test('a skill gets the files it imports and the ones those need, and no other', async () => {
  const { kit, skills } = await setUp('used')
  const cli = join(skills, 'uses-kit', 'scripts', 'cli')

  await mkdir(cli)
  await writeFile(join(cli, 'page.ts'), "import type { Cdp } from '../kit/cdp.ts'\n")
  await writeFile(join(skills, 'uses-kit', 'scripts', 'run.ts'), 'export {}\n')

  const copies = await planKitCopies(kit, skills)

  expect(copies.map((copy) => copy.file)).toEqual(['cdp.ts', 'result.ts'])
})

test('a copy the skill no longer uses is reported and removed, a file of its own is kept', async () => {
  const { kit, skills } = await setUp('unused')
  const folder = join(skills, 'uses-kit', 'scripts', 'kit')
  const copies = await planKitCopies(kit, skills)

  await writeFile(join(folder, 'result.ts'), copies[0]?.expected ?? '')
  await writeFile(
    join(folder, 'browser.ts'),
    '// Copied from kit/browser.ts by `bun run sync:kit`: edit the original, then run it again.\n\n',
  )
  await writeFile(join(folder, 'mine.ts'), 'export {}\n')

  const issues = await findKitDrift(kit, skills)

  expect(issues.map((issue) => issue.path)).toEqual([
    'skills/uses-kit/scripts/kit/browser.ts',
    'skills/uses-kit/scripts/kit/mine.ts',
  ])
  expect(await unusedKitCopies(skills, copies)).toEqual([join(folder, 'browser.ts')])
})
