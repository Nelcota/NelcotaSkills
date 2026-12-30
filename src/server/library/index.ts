import { eq, sql } from 'drizzle-orm'

import type { SignedIn } from '#server/auth'
import { openDatabase, tables } from '#server/database'
import { done } from '#server/http'

const { customer } = tables

/** The skills whose "new" and "updated" marks were already seen. */
export const markOpened = async ({ user }: SignedIn, skills: readonly string[]) => {
  const added = sql`${customer.openedSkills} || ${sql.param([...skills])}::text[]`

  await openDatabase()
    .update(customer)
    .set({ openedSkills: sql`array(select distinct unnest(${added}))` })
    .where(eq(customer.userId, user.id))

  return done(null)
}

type Favorite = { skill: string; isFavorite: boolean }

/** The last one kept goes to the end of the list. */
export const setFavorite = async ({ user }: SignedIn, { skill, isFavorite }: Favorite) => {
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
