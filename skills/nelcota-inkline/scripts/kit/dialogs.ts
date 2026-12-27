// Copied from kit/dialogs.ts by `bun run sync:kit`: edit the original, then run it again.

// alert(), confirm() and "Leave site?" hold the page until someone answers. In a browser the audit opened for itself
// they are accepted. In a tab of the user's nothing is: a yes there could delete a record or throw a draft away.

import type { Cdp } from './cdp.ts'
import { isRecord } from './result.ts'

export type TabOwner = 'audit' | 'user'

export const UNSAVED = 'the tab asked before leaving, so it may hold unsaved changes: it was left as it is. Save or discard them there, then run the audit again'

export const answerDialogs = (cdp: Cdp, owner: TabOwner) => {
  const stays = new Set<(error: Error) => void>()

  cdp.on('Page.javascriptDialogOpening', (params) => {
    cdp.send('Page.handleJavaScriptDialog', { accept: owner === 'audit' }).catch(() => undefined)

    if (owner === 'audit' || !isRecord(params) || params['type'] !== 'beforeunload') return

    for (const stay of stays) stay(new Error(UNSAVED))
  })

  return {
    // A navigation the user's tab may refuse: it fails at once, instead of waiting for a page that will not come.
    leave: async <T>(navigate: () => Promise<T>): Promise<T> => {
      const refusal: { stay: (error: Error) => void } = { stay: () => undefined }
      const refused = new Promise<never>((_resolve, reject) => {
        refusal.stay = reject
      })

      stays.add(refusal.stay)

      try {
        return await Promise.race([navigate(), refused])
      } finally {
        stays.delete(refusal.stay)
      }
    },
  }
}
