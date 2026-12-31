import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import { readConfig } from '#server/config'

const connect = () => {
  return drizzle(postgres(readConfig().DATABASE_URL, { onnotice: () => undefined }))
}

type Database = ReturnType<typeof connect>

/** What a function needs to read and write: the whole database, or one transaction of it. */
export type Store = Pick<
  Database,
  'delete' | 'execute' | 'insert' | 'select' | 'transaction' | 'update'
>

declare global {
  // Vite loads this file again on every edit: the connections of before are used, not left open.
  var nelcotaDatabase: Database | undefined
}

/** Connects on the first question. Building the pages never asks one. */
export const openDatabase = (): Database => {
  globalThis.nelcotaDatabase ??= connect()

  return globalThis.nelcotaDatabase
}
