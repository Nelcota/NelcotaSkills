// Runs the skill's CLI on one of the pages beside this file.

import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-clicks/scripts/clicks.ts', import.meta.url),
)

export const TIMEOUT = 150_000

export const pageFile = (name: string) =>
  fileURLToPath(new URL(`fixtures/${name}`, import.meta.url))

export const click = (target: string, options: string[] = []) =>
  new Promise<{ code: number | null; output: string }>((resolve) => {
    const child = spawn(process.execPath, [CLI, target, ...options])
    let output = ''

    const read = (chunk: Buffer) => {
      output += chunk.toString()
    }

    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.once('close', (code) => resolve({ code, output: output.trim() }))
  })
