// Runs the skill's CLI on a page served by the orders server, for the tests beside this file.

import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { serveOrders } from './orders-server.ts'

const CLI = fileURLToPath(
  new URL('../../../skills/nelcota-slow/scripts/slow.ts', import.meta.url),
)
export const TIMEOUT = 150_000

export const fixture = (name: string) =>
  readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8')

export const SAVE = [
  '--fill',
  'type:#note=Gate closed',
  '--save',
  '#save',
  '--made',
  '#notes li',
]

export const run = async (html: string, options: string[]) => {
  const shop = await serveOrders(html)

  const result = await new Promise<{ code: number | null; lines: string[] }>((resolve) => {
    const child = spawn(process.execPath, [CLI, shop.url, ...options])
    let output = ''

    const read = (chunk: Buffer) => {
      output += chunk.toString()
    }

    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.once('close', (code) => resolve({ code, lines: output.trim().split('\n') }))
  })

  shop.close()

  return result
}

export const those = (lines: string[], state: string) =>
  lines.filter((line) => line.startsWith(state)).map((line) => line.slice(8))
