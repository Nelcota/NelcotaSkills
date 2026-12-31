// Starts the app the person gave a command for, on the port of the address, and stops it with everything it started.

import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { connect } from 'node:net'

import { fail, ok, type Result } from '../kit/result.ts'

export type App = { stop: () => void }

const POLL = 200
const STARTS_IN = 60_000
const SHOWN = 300

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const portOf = (url: string) => {
  const { port, protocol } = new URL(url)

  if (port !== '') return port


  return protocol === 'https:' ? '443' : '80'
}

// Something listens there: what it answers, and how fast, is for the page to show.
export const isTaken = (url: string) =>
  new Promise<boolean>((resolve) => {
    const socket = connect({ host: new URL(url).hostname.replaceAll(/[[\]]/g, ''), port: Number(portOf(url)) })

    const settle = (value: boolean) => {
      socket.destroy()
      resolve(value)
    }

    socket.once('connect', () => settle(true))
    socket.once('error', () => settle(false))
  })

// The command runs in a shell, and the server is a child of it: stopping only the shell would leave the server on.
const stopTree = (child: ChildProcess) => {
  if (child.pid === undefined || child.exitCode !== null) return

  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' })

    return
  }

  try {
    process.kill(-child.pid)
  } catch {
    child.kill()
  }
}

export const startApp = async (command: string, url: string): Promise<Result<App>> => {
  if (await isTaken(url)) return fail(`something already runs at ${url}: give --start an address with a free port`)

  const child = spawn(command, { shell: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PORT: portOf(url) } })
  let said = ''

  const hear = (chunk: Buffer) => {
    said = `${said}${chunk.toString()}`.slice(-SHOWN)
  }

  const stop = () => {
    process.off('exit', stop)
    stopTree(child)
  }

  child.stdout.on('data', hear)
  child.stderr.on('data', hear)
  // Also when this script is interrupted.
  process.on('exit', stop)

  for (let waited = 0; waited < STARTS_IN && child.exitCode === null; waited += POLL) {
    if (await isTaken(url)) return ok({ stop })

    await sleep(POLL)
  }

  stop()

  return fail(`"${command}" did not start at ${url}: ${said.trim() === '' ? 'it printed nothing' : said.trim()}`)
}
