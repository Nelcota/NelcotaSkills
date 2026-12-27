import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

import { resolveSkillsRoot } from '#core'

import { planKitCopies, unusedKitCopies } from './kit'

// The shared scripts live once in kit/; each skill that uses them gets its own copy, so the
// skills CLI, which installs only the skill folder, still installs everything the skill runs.
// Only the files it imports: a skill that opens no browser carries no code that could.
const skillsRoot = resolveSkillsRoot(process.env)
const copies = await planKitCopies(resolve('kit'), skillsRoot)

for (const copy of copies) {
  await mkdir(dirname(copy.target), { recursive: true })
  await writeFile(copy.target, copy.expected)
}

const unused = await unusedKitCopies(skillsRoot, copies)

for (const file of unused) await rm(file)

const skills = new Set(copies.map((copy) => copy.skill))

console.info(
  `kit: ${copies.length} file(s) copied into ${skills.size} skill(s), ${unused.length} unused removed`,
)
