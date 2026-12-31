import { t } from '#shared/i18n'

import type { Mail, SecurityChange } from './mail-types.ts'

/** How long a code or a link of an e-mail works. */
export const LINK_MINUTES = 15

const deadline = () => t('mail.minutes', { count: LINK_MINUTES })

const linkTo = (token: string) => `/link?codigo=${encodeURIComponent(token)}`

type Confirm = {
  to: string
  /** Typed on the page the person has open. */
  code: string
  /** In the button, for who opens the message instead. */
  token: string
}

export const writeConfirmMail = ({ to, code, token }: Confirm): Mail => ({
  subject: t('inbox.confirmSubject', { code: `${code.slice(0, 3)} ${code.slice(3)}` }),
  title: t('inbox.confirmTitle'),
  blocks: [
    { type: 'text', text: t('inbox.confirmText', { email: to }) },
    { type: 'code', code },
    {
      type: 'actions',
      main: { label: t('inbox.confirmAction'), path: linkTo(token) },
    },
    { type: 'note', text: t('inbox.confirmNote', { deadline: deadline() }) },
  ],
})

const LINKS = {
  'sign-in-link': {
    subject: 'inbox.signInSubject',
    title: 'inbox.signInTitle',
    text: 'inbox.signInText',
    action: 'inbox.signInAction',
  },
  'new-password-link': {
    subject: 'inbox.passwordTitle',
    title: 'inbox.passwordTitle',
    text: 'inbox.passwordText',
    action: 'inbox.passwordAction',
  },
  'new-email-link': {
    subject: 'inbox.newEmailTitle',
    title: 'inbox.newEmailTitle',
    text: 'inbox.newEmailText',
    action: 'inbox.confirmAction',
  },
} as const

type LinkMailKind = keyof typeof LINKS

type LinkMail = { kind: LinkMailKind; to: string; token: string }

export const writeLinkMail = ({ kind, to, token }: LinkMail): Mail => {
  const words = LINKS[kind]

  return {
    subject: t(words.subject),
    title: t(words.title),
    blocks: [
      { type: 'text', text: t(words.text, { email: to }) },
      { type: 'actions', main: { label: t(words.action), path: linkTo(token) } },
      { type: 'note', text: t('inbox.linkNote', { deadline: deadline() }) },
    ],
  }
}

export const writeAddressMail = (newEmail: string): Mail => ({
  subject: t('inbox.changedTitle'),
  title: t('inbox.changedTitle'),
  blocks: [
    { type: 'text', text: t('inbox.changedText', { email: newEmail }) },
    { type: 'actions', main: { label: t('inbox.changedAction'), path: '/ajuda' } },
    { type: 'note', text: t('inbox.changedNote') },
  ],
})

export const writeDeletedMail = (): Mail => ({
  subject: t('inbox.deletedSubject'),
  title: t('inbox.deletedTitle'),
  blocks: [
    {
      type: 'text',
      text: t('inbox.deletedText', {
        period: t('mail.toDefine', { what: t('inbox.defineFiscal') }),
      }),
    },
    { type: 'note', text: t('inbox.freeStay') },
  ],
})

const CHANGE_TITLES = {
  'google-on': 'inbox.googleOn',
  'google-off': 'inbox.googleOff',
  'two-steps-on': 'inbox.twoStepsOn',
  'two-steps-off': 'inbox.twoStepsOff',
  'new-codes': 'inbox.newCodes',
} as const satisfies Record<SecurityChange, string>

type Security = {
  to: string
  change: SecurityChange
  /** The browser it was done from, and when. */
  place: string
  day: string
}

export const writeSecurityMail = ({ to, change, place, day }: Security): Mail => ({
  subject: t('inbox.securitySubject'),
  title: t(CHANGE_TITLES[change]),
  blocks: [
    { type: 'text', text: t('inbox.securityText') },
    {
      type: 'facts',
      rows: [
        { label: t('inbox.when'), value: day },
        { label: t('inbox.where'), value: place },
        { label: t('inbox.account'), value: to },
      ],
    },
    { type: 'actions', main: { label: t('inbox.changedAction'), path: '/ajuda' } },
    { type: 'note', text: t('inbox.securityNote') },
  ],
})
