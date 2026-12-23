// Small git repositories on disk: a committed version, then the change that reach reads.

import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { findReach } from '#skills/nelcota-rigor/scripts/reach/report.ts'
import { readRepository } from '#skills/nelcota-rigor/scripts/reach/repository.ts'

export const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-rigor/scripts/reach.ts', import.meta.url),
)

export type Files = Record<string, string | null>

export const runGit = (dir: string, ...args: string[]) =>
  spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd: dir,
    encoding: 'utf8',
  })

const writeOne = (full: string, text: string | null) => {
  if (text === null) return rmSync(full)

  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, text)
}

// A file whose text is null is deleted.
const write = (dir: string, files: Files) => {
  for (const [path, text] of Object.entries(files)) writeOne(join(dir, path), text)
}

export const writeProject = (before: Files, change: Files) => {
  const dir = mkdtempSync(join(tmpdir(), 'reach-'))

  write(dir, before)
  runGit(dir, 'init', '-q')
  runGit(dir, 'add', '-A')
  runGit(dir, 'commit', '-qm', 'before')
  write(dir, change)

  return dir
}

export const placesIn = (dir: string, base = 'HEAD') => {
  const repository = readRepository(dir, base)

  if (!repository.ok) throw new Error(repository.error)

  return findReach(repository.value).flatMap((group) =>
    group.places.map((place) => ({ at: `${place.file}:${place.line}`, why: place.why })),
  )
}
