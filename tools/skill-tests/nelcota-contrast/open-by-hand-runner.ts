// Opens a page in a running Chrome and shows its menu, as someone would by hand before an audit.
// Runs on its own: the test DOM replaces fetch and WebSocket in the process of the tests.

import { listTargets } from '#skills/nelcota-contrast/scripts/kit/browser.ts'
import { connectCdp } from '#skills/nelcota-contrast/scripts/kit/cdp.ts'

const LOAD_TIMEOUT = 30_000
const [http = '', url = ''] = process.argv.slice(2)
const tab = (await listTargets(http)).find((target) => target.type === 'page')

if (tab === undefined) throw new Error('the browser opened no tab')

const cdp = await connectCdp(tab.webSocketDebuggerUrl)

await cdp.send('Page.enable')

const loaded = cdp.once('Page.loadEventFired', LOAD_TIMEOUT)

await cdp.send('Page.navigate', { url })
await loaded.done
await cdp.send('Runtime.evaluate', { expression: "menu.classList.add('open')" })
cdp.close()
