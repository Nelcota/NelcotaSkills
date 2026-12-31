import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { loadCatalog, resolveSkillsRoot, type Skill } from '#core'
import { canUsePaid, readBilling } from '#server/billing'
import { readToday } from '#server/clock'

const isFree = ({ page }: Skill) => page?.product?.isFree === true

const isOnSale = ({ page }: Skill) => page !== null && page.product !== null

/** The skills this person may use today: the free ones always, the paid ones while the plan works. */
const listAllowed = async (userId: string) => {
  const [{ skills }, { subscription }, today] = await Promise.all([
    loadCatalog(process.env),
    readBilling(userId),
    readToday(),
  ])
  const hasPaid = canUsePaid(subscription, today)

  return skills.filter((skill) => isOnSale(skill) && (hasPaid || isFree(skill)))
}

const readFilesNow = async ({ name, files }: Skill) => {
  const folder = join(resolveSkillsRoot(process.env), name)

  return Promise.all(
    files.map(async ({ path }) => ({ path, bytes: await readFile(join(folder, path)) })),
  )
}

/** The files of the site never change while it runs, and every computer asks for them many times. */
const kept = new Map<string, ReturnType<typeof readFilesNow>>()

const readFiles = (skill: Skill) => {
  // On a developer's computer an edit has to show up without a restart, as in the catalog.
  if (process.env['NODE_ENV'] !== 'production') return readFilesNow(skill)

  const reading = kept.get(skill.name) ?? readFilesNow(skill)

  kept.set(skill.name, reading)
  // A read that failed is not an answer to keep.
  reading.catch(() => kept.delete(skill.name))

  return reading
}

/** Changes when any file of the skill does, so a computer only downloads what is new. */
const versionOf = (files: Awaited<ReturnType<typeof readFiles>>) => {
  const hash = createHash('sha256')

  for (const { path, bytes } of files) hash.update(path).update('\0').update(bytes)

  return hash.digest('hex').slice(0, 12)
}

/** What a computer may have, by name and version. A skill that left the list has to be removed. */
export const listSkillVersions = async (userId: string) => {
  const allowed = await listAllowed(userId)

  return Promise.all(
    allowed.map(async (skill) => ({
      name: skill.name,
      version: versionOf(await readFiles(skill)),
    })),
  )
}

/** The files of one skill, or null for one this person may not have today. */
export const readSkillFiles = async (userId: string, name: string) => {
  const skill = (await listAllowed(userId)).find((item) => item.name === name)

  if (skill === undefined) return null

  const files = await readFiles(skill)

  return {
    name,
    version: versionOf(files),
    files: files.map(({ path, bytes }) => ({ path, content: bytes.toString('base64') })),
  }
}
