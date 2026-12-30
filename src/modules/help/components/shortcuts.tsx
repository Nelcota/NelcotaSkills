import { Link, linkOptions } from '@tanstack/react-router'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import type { ShortcutName } from '../help.types'

const LINKS = {
  changePayment: { label: 'help.changePayment', target: linkOptions({ to: '/assinatura' }) },
  receipt: { label: 'help.getReceipt', target: linkOptions({ to: '/assinatura/recibos' }) },
  connect: { label: 'help.connectAgain', target: linkOptions({ to: '/conectar' }) },
  password: { label: 'help.changePassword', target: linkOptions({ to: '/configuracoes' }) },
  refund: { label: 'help.askRefund', target: linkOptions({ to: '/reembolso' }) },
  forgot: { label: 'help.forgotPassword', target: linkOptions({ to: '/entrar' }) },
  signIn: { label: 'help.signIn', target: linkOptions({ to: '/entrar' }) },
  signUp: { label: 'help.createAccount', target: linkOptions({ to: '/criar-conta' }) },
  free: { label: 'help.installFree', target: linkOptions({ to: '/gratis' }) },
} as const satisfies Record<ShortcutName, unknown>

type ShortcutsProps = {
  names: readonly ShortcutName[]
}

/** What the person can do right now about the subject, before writing. */
export const Shortcuts = ({ names }: ShortcutsProps) => {
  return (
    <section aria-labelledby="shortcuts-title">
      <h2
        id="shortcuts-title"
        className="text-heading"
      >
        {t('help.shortcuts')}
      </h2>

      <ul className="mt-5">
        {names.map((name) => (
          <li key={name}>
            <Link
              {...LINKS[name].target}
              className="group flex min-h-15 items-center justify-between gap-3 text-lead hover:text-accent"
            >
              {t(LINKS[name].label)}

              <Icon
                name="arrow"
                className="size-5 shrink-0 text-accent transition-transform group-hover:translate-x-1"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
