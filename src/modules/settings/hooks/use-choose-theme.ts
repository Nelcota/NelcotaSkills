import { backend, type Theme, useAction } from '#shared/backend'
import { showTheme } from '#shared/theme'

/** Paints the page at once and saves in the account. A failure keeps the choice on this screen. */
export const useChooseTheme = () => {
  const { error, run } = useAction()

  const choose = async (theme: Theme) => {
    showTheme(theme)

    const outcome = await run(() => backend.account.saveSettings({ theme }))

    if (outcome.ok) showTheme(null)
  }

  return { error, choose }
}
