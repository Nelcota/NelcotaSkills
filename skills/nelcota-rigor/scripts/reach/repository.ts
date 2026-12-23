import { spawnSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// isNew: the whole file is new, so nothing was there to be copied or used elsewhere.
export type Hunk = { file: string; line: number; removed: string[]; added: string[]; isNew: boolean }
export type SourceFile = { path: string; lines: string[] }
export type Repository = { files: SourceFile[]; hunks: Hunk[] }
export type Read = { ok: true; value: Repository } | { ok: false; error: string }

const MAX_BYTES = 400_000
const NOT_WRITTEN_BY_HAND =
  /(?:^|\/)(?:node_modules|dist|build|vendor|coverage|\.git)\/|(?:^|\/)\.\w+\/skills\/|(?:^|\/)[\w.-]*lock(?:\.\w+)?$|-lock\.\w+$|\.(?:min\.\w+|map|svg|snap)$/

const git = (folder: string, args: string[]) =>
  spawnSync('git', ['-c', 'core.quotepath=off', ...args], { cwd: folder, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })

const readSource = (folder: string, path: string): SourceFile | null => {
  try {
    const full = join(folder, path)

    if (statSync(full).size > MAX_BYTES) return null

    const text = readFileSync(full, 'utf8')

    if (text.includes('\0')) return null

    return { path, lines: text.split(/\r?\n/) }
  } catch {
    // Deleted in the working tree, or a link to nowhere: nothing to search.
    return null
  }
}

const HEADER = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/

// The first such line is the file's name: it comes before any line of the file itself.
const pathAfter = (mark: string, lines: string[]) => (lines.find((line) => line.startsWith(mark)) ?? mark).slice(mark.length).replace(/^[ab]\//, '')

const addLine = (hunk: Hunk | undefined, line: string) => {
  if (line.startsWith('-')) hunk?.removed.push(line.slice(1))

  if (line.startsWith('+')) hunk?.added.push(line.slice(1))
}

// One file of the diff: its two names, then its hunks.
const hunksOf = (section: string): Hunk[] => {
  const lines = section.split(/\r?\n/)
  const start = lines.findIndex((line) => HEADER.test(line))

  if (start === -1) return []

  const before = pathAfter('--- ', lines)
  const after = pathAfter('+++ ', lines)
  const file = after === '/dev/null' ? before : after
  const hunks: Hunk[] = []

  for (const line of lines.slice(start)) {
    const from = HEADER.exec(line)?.[1]

    if (from !== undefined) hunks.push({ file, line: Number(from), removed: [], added: [], isNew: before === '/dev/null' })

    addLine(hunks.at(-1), line)
  }

  return hunks
}

export const parseDiff = (diff: string) => diff.split(/^(?=diff --git )/m).flatMap(hunksOf)

export const readRepository = (folder: string, base: string): Read => {
  const top = git(folder, ['rev-parse', '--show-toplevel'])

  if (top.status !== 0) return { ok: false, error: `${folder} is not inside a git repository` }

  const root = top.stdout.trim()
  const diff = git(root, ['diff', '--no-color', '--no-ext-diff', '--no-renames', '-U0', base, '--'])

  if (diff.status !== 0) return { ok: false, error: `git diff ${base} failed: ${diff.stderr.trim()}` }

  const listed = git(root, ['ls-files', '-co', '--exclude-standard', '-z'])
  const paths = [...new Set(listed.stdout.split('\0'))].filter((path) => path !== '' && !NOT_WRITTEN_BY_HAND.test(path))
  const files = paths.flatMap((path) => readSource(root, path) ?? [])

  return { ok: true, value: { files, hunks: parseDiff(diff.stdout).filter((hunk) => !NOT_WRITTEN_BY_HAND.test(hunk.file)) } }
}
