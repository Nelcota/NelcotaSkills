// Audits a tab of a running Chrome the way someone would have left it: with a note half written, then with a button
// that asks before it deletes. Prints what each audit answered and what the tab holds afterwards, as JSON.
// Runs on its own: the test DOM replaces fetch and WebSocket in the process of the tests.
// Usage: bun user-tab-runner.ts <skills folder> <page> <output folder>

import { spawn } from 'node:child_process'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

import { findBrowser, launchBrowser, listTargets } from '#kit/browser.ts'
import { connectCdp, type Cdp } from '#kit/cdp.ts'
import { isRecord } from '#kit/result.ts'

const [skills = '', page = '', out = ''] = process.argv.slice(2).map((path) => resolve(path))
const url = pathToFileURL(page).href
const LOAD_TIMEOUT = 30_000

const read = async (cdp: Cdp, expression: string) => {
  const answer = await cdp.send('Runtime.evaluate', { expression, returnByValue: true })
  const result = isRecord(answer) ? answer['result'] : undefined

  return isRecord(result) ? String(result['value']) : ''
}

const audit = (http: string, skill: string, name: string, ...extra: string[]) =>
  new Promise<{ code: number | null; output: string }>((done) => {
    const script = join(skills, `nelcota-${skill}`, 'scripts', `${skill}.ts`)
    const args = [script, 'audit', url, '--cdp', http, '--out', join(out, `${skill}-${name}`)]
    const child = spawn(process.execPath, [...args, '--format', 'text', ...extra], { cwd: out })
    let output = ''

    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()))
    child.once('close', (code) => done({ code, output }))
  })

const openPage = async (cdp: Cdp) => {
  const loaded = cdp.once('Page.loadEventFired', LOAD_TIMEOUT)

  await cdp.send('Page.navigate', { url })
  await loaded.done
}

// A real press and real typing: a browser only asks before leaving a page someone has used.
const writeNote = async (cdp: Cdp) => {
  await read(cdp, "document.getElementById('note').focus()")
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', text: 'a' })
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'a' })
  await cdp.send('Input.insertText', { text: ' draft' })
}

const auditDraft = async (http: string, webSocket: string, skill: string) => {
  const before = await connectCdp(webSocket)

  await before.send('Page.enable')
  // The note of the audit before is cleared first, or this load would be asked about too.
  await read(
    before,
    "(() => { const note = document.getElementById('note'); if (note) note.value = '' })()",
  )
  await openPage(before)
  await writeNote(before)
  before.close()

  const { code, output } = await audit(http, skill, 'draft')
  const after = await connectCdp(webSocket)
  const note = await read(after, "document.getElementById('note').value")

  after.close()

  return { code, saysWhy: output.includes('unsaved changes'), note }
}

const auditDelete = async (http: string, webSocket: string) => {
  const before = await connectCdp(webSocket)

  await read(before, "document.getElementById('note').value = ''")
  before.close()

  await audit(http, 'contrast', 'delete', '--open', '#delete', '--expect', '#delete')

  const after = await connectCdp(webSocket)
  const answers = await read(after, "localStorage.getItem('answers') ?? ''")

  after.close()

  return [...new Set(answers.trim().split(' '))]
}

const browser = await launchBrowser(findBrowser(null) ?? '', 'nelcota-user-tab-')

try {
  const tab = (await listTargets(browser.http)).find((target) => target.type === 'page')

  if (tab === undefined) throw new Error('the browser opened no tab')

  const drafts: Record<string, unknown> = {}

  for (const skill of ['inkline', 'focus', 'contrast']) {
    drafts[skill] = await auditDraft(browser.http, tab.webSocketDebuggerUrl, skill)
  }

  const answers = await auditDelete(browser.http, tab.webSocketDebuggerUrl)

  console.log(JSON.stringify({ drafts, answers }))
} finally {
  await browser.close()
}
