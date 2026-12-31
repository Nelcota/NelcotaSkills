import { eq, sql } from 'drizzle-orm'

import { loadCatalog } from '#core'
import type { SignedIn } from '#server/auth'
import { openDatabase, tables } from '#server/database'
import { done } from '#server/http'

const { customer } = tables

/** Only names of skills that exist are kept: the browser may send anything. */
const onlyReal = async (names: readonly string[]) => {
  const catalog = await loadCatalog(process.env)

  return names.filter((name) => catalog.find(name) !== null)
}

/** The skills whose "new" and "updated" marks were already seen. */
export const markOpened = async ({ user }: SignedIn, names: readonly string[]) => {
  const skills = await onlyReal(names)
  const added = sql`${customer.openedSkills} || ${sql.param(skills)}::text[]`

  await openDatabase()
    .update(customer)
    .set({ openedSkills: sql`array(select distinct unnest(${added}))` })
    .where(eq(customer.userId, user.id))

  return done(null)
}

type Favorite = { skill: string; isFavorite: boolean }

/** The last one kept goes to the end of the list. */
export const setFavorite = async ({ user }: SignedIn, { skill, isFavorite }: Favorite) => {
  if ((await onlyReal([skill])).length === 0) return done(null)

  const others = sql`array_remove(${customer.favoriteSkills}, ${skill})`

  await openDatabase()
    .update(customer)
    .set({ favoriteSkills: isFavorite ? sql`array_append(${others}, ${skill})` : others })
    .where(eq(customer.userId, user.id))

  return done(null)
}

export const updateSkills = async ({ user }: SignedIn) => {
  await openDatabase()
    .update(customer)
    .set({ skillsUpdatedAt: sql`now()` })
    .where(eq(customer.userId, user.id))

  return done(null)
}
