import { createAuthEndpoint } from 'better-auth/api'
import { setSessionCookie } from 'better-auth/cookies'

import { z } from '#contract'

/**
 * Signs in who proved who they are some other way, such as with a link of an e-mail. It has no
 * address, so only the server itself can call it.
 */
export const openSessionPlugin = () => {
  return {
    id: 'open-session',
    endpoints: {
      openSession: createAuthEndpoint.serverOnly(
        { method: 'POST', body: z.object({ userId: z.string() }) },
        async (context) => {
          const { internalAdapter } = context.context
          const user = await internalAdapter.findUserById(context.body.userId)

          if (user === null) throw new Error('Nobody has this account.')

          const session = await internalAdapter.createSession(user.id)

          await setSessionCookie(context, { session, user })

          return context.json({ token: session.token })
        },
      ),
    },
  }
}
