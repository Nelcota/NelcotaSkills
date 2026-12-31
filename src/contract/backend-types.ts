/**
 * Everything the screens ask of a server, and nothing about how it answers. The demo in
 * demo-backend.ts answers from the browser; a real one implements the same `Backend`.
 */

/** Failures any call can have, besides its own. */
export type CommonFailure = 'offline' | 'unavailable'

export type Outcome<Value, Failure extends string = never> =
  | { ok: true; value: Value }
  | { ok: false; error: CommonFailure | Failure }

export type Plan = 'monthly' | 'yearly'

export type PaymentMethod = { kind: 'pix' } | { kind: 'card'; lastDigits: string }

type SubscriptionStatus =
  /** Paid and renewing. */
  | 'active'
  /** The last charge failed: the skills work until `graceUntil`. */
  | 'past-due'
  /** It will not renew: the skills work until `usableUntil`. */
  | 'canceled'
  /** Over, by the end of the period or by a refund. */
  | 'ended'

export type Subscription = {
  status: SubscriptionStatus
  plan: Plan
  /** In cents. */
  price: number
  /** Days as YYYY-MM-DD. */
  startedOn: string
  nextChargeOn: string
  usableUntil: string
  /** Until when a full refund can be asked for, or null when the time is over. */
  refundUntil: string | null
  graceUntil: string | null
  method: PaymentMethod
  /** The plan that starts on the next charge, when a change was asked for. */
  nextPlan: Plan | null
}

export type Receipt = {
  /** Such as 2026-000128. */
  id: string
  paidOn: string
  plan: Plan
  /** What was paid, in cents, after the discount. */
  total: number
  discount: { code: string; amount: number } | null
  method: PaymentMethod
  refundedOn: string | null
  periodEndsOn: string
  nextChargeOn: string | null
  /** Who paid, as it was that day: a new name or CPF never changes an old receipt. */
  payer?: { name: string | null; document: string | null; email: string } | undefined
}

export type AssistantName = 'claude' | 'codex' | 'gemini' | 'cursor' | 'copilot'

export type Device = {
  id: string
  name: string
  system: string
  kind: 'laptop' | 'desktop'
  isConnected: boolean
  isInUse: boolean
  assistants: AssistantName[]
}

export type Account = {
  email: string
  /** Asked for on the first payment. */
  name: string | null
  /** The address of the photo the person chose. Only they see it. */
  photo?: string | null | undefined
  /** CPF or CNPJ, already masked for display. */
  document: string | null
  /** False for who only signs in with Google. */
  hasPassword: boolean
  /** Whether Google opens the account too. Without a password it is the only way in. */
  hasGoogle?: boolean | undefined
  /** A code from the phone besides the password. */
  hasTwoSteps?: boolean | undefined
}

/** "system" follows the computer. */
export type Theme = 'dark' | 'light' | 'system'

type AvatarColor = 'graphite' | 'green' | 'orange' | 'sand' | 'steel'

export type Settings = {
  theme: Theme
  /** The news of the skills. Billing and security always arrive. */
  hasNewsByEmail: boolean
  /** A message some days before each charge. */
  hasChargeReminder: boolean
  /** The skills of the connected computers update by themselves. */
  hasAutoUpdate: boolean
  /** Behind the letters of the name, while there is no photo. */
  avatarColor: AvatarColor
  /** Less motion, whatever the computer says. */
  isCalm: boolean
}

/** A browser where the account is open. */
export type Access = {
  id: string
  /** Such as "Chrome no Windows". */
  place: string
  /** Null when the site does not know which one it is. */
  browser: 'chrome' | 'edge' | 'firefox' | 'safari' | null
  system: 'android' | 'apple' | 'windows' | null
  isPhone: boolean
  lastSeenOn: string
  isCurrent: boolean
}

/** What the screens know about the person. Null means nobody is signed in. */
export type Session = {
  /** The day it is for the server, which is the one the charges go by. */
  today?: string | undefined
  account: Account
  subscription: Subscription | null
  receipts: Receipt[]
  devices: Device[]
  /** The skills opened in the library: their "new" and "updated" marks are gone. */
  openedSkills?: string[] | undefined
  /** The skills the person keeps at hand. */
  favoriteSkills?: string[] | undefined
  /** Only what the person changed. */
  settings?: Partial<Settings> | undefined
  accesses?: Access[] | undefined
}

/**
 * What is known of who is signed in. It starts unknown, and may stay so: with no connection or
 * with the server down. `ended` is a session that was open and is not anymore.
 */
export type SessionState = 'ended' | 'offline' | 'ready' | 'unavailable' | 'unknown'

export type EmailLinkPurpose = 'confirm-account' | 'sign-in' | 'new-password' | 'new-email'

export type Coupon = {
  code: string
  percent: number
}

export type Order = {
  plan: Plan
  name: string
  document: string
  couponCode: string | null
}

export type CardData = {
  number: string
  expiry: string
  securityCode: string
}

export type PixCharge = {
  /** The text to paste in the bank app. */
  code: string
  /** When it stops working, in milliseconds since 1970. */
  expiresAt: number
}

export type PixStatus = 'waiting' | 'paid' | 'refused' | 'expired'

export type HelpTopic = 'billing' | 'access' | 'skill' | 'refund' | 'other'

export type HelpTicket = {
  id: string
  topic: HelpTopic
  email: string
  answerBy: string
}

/** The id is of the request, not of the computer it may become. */
export type DeviceRequest = Pick<Device, 'id' | 'name' | 'system' | 'kind'>

/** The second step comes after the password and after a link alike. */
export type SecondStepProblem = 'needs-code' | 'too-many' | 'wrong-code'

/** Who the person is and how they get in. */
export type AccountBackend = {
  /** Only says the address: the password goes with the code, from who can read the message. */
  signUp: (email: string) => Promise<Outcome<null, 'email-taken' | 'google-account'>>
  confirmEmail: (data: {
    email: string
    code: string
    password: string
  }) => Promise<Outcome<null, 'expired-code' | 'wrong-code'>>
  sendCodeAgain: (email: string) => Promise<Outcome<null, 'too-many'>>
  /**
   * With the second step on, the right password alone answers `needs-code`. The code is the one of
   * the app or a recovery code, which works once. Too many wrong ones lock both for a while.
   */
  signIn: (data: {
    email: string
    password: string
    code?: string
  }) => Promise<
    Outcome<
      null,
      'google-account' | 'needs-code' | 'too-many' | 'wrong-code' | 'wrong-credentials'
    >
  >
  signInWithGoogle: () => Promise<Outcome<null>>
  signOut: () => Promise<void>
  /** Always answers the same for a known and an unknown address, so it tells nobody who has an account. */
  sendEmailLink: (data: {
    email: string
    purpose: 'new-password' | 'sign-in'
  }) => Promise<Outcome<null, 'too-many'>>
  /**
   * Opens the link of an e-mail and does what it says. `new-password` and `confirm-account` do
   * nothing yet: they wait for `setPassword`.
   */
  openEmailLink: (data: {
    token: string
    code?: string
  }) => Promise<
    Outcome<{ purpose: EmailLinkPurpose; email: string }, 'expired-link' | SecondStepProblem>
  >
  setPassword: (data: {
    token: string
    password: string
    code?: string
  }) => Promise<Outcome<null, 'expired-link' | 'same-password' | SecondStepProblem>>
  changeEmail: (data: {
    email: string
    password: string
  }) => Promise<Outcome<null, 'email-taken' | 'wrong-password'>>
  saveName: (name: string) => Promise<Outcome<null>>
  /**
   * A square WebP as a data URL, or null to take the photo away. The server checks what it really
   * is, deletes the one before and gives back an address of its own.
   */
  savePhoto: (photo: string | null) => Promise<Outcome<null>>
  /** Changes only what it is given. */
  saveSettings: (change: Partial<Settings>) => Promise<Outcome<null>>
  /**
   * Whatever changes how the account is protected takes the password again, and sends an e-mail
   * saying what changed. Google may be connected with another address than the account's.
   */
  connectGoogle: (password: string) => Promise<Outcome<null, 'wrong-password'>>
  disconnectGoogle: (password: string) => Promise<Outcome<null, 'wrong-password'>>
  /** Answers the address (otpauth:) the authenticator app reads, with the key in it. */
  startTwoSteps: (password: string) => Promise<Outcome<string, 'wrong-password'>>
  /** Answers the codes that open the account without the phone. */
  confirmTwoSteps: (code: string) => Promise<Outcome<string[], 'too-many' | 'wrong-code'>>
  stopTwoSteps: (password: string) => Promise<Outcome<null, 'wrong-password'>>
  /** New codes; the ones from before stop working. */
  renewRecoveryCodes: (password: string) => Promise<Outcome<string[], 'wrong-password'>>
  /** Updates the skills of the connected computers now, for who turned the automatic way off. */
  updateSkills: () => Promise<Outcome<null>>
  /** Signs out of one browser. */
  leaveAccess: (id: string) => Promise<Outcome<null>>
  /** Signs out of every browser but this one. */
  leaveOthers: () => Promise<Outcome<null>>
  exportData: () => Promise<Outcome<string>>
  deleteAccount: (
    password: string | null,
  ) => Promise<Outcome<null, 'active-subscription' | 'wrong-password'>>
}

/** What is paid, and what can be done about it. */
export type BillingBackend = {
  checkCoupon: (data: {
    code: string
    plan: Plan
  }) => Promise<Outcome<Coupon, 'expired' | 'not-found' | 'yearly-only'>>
  payWithCard: (data: { order: Order; card: CardData }) => Promise<Outcome<null, 'refused'>>
  createPix: (order: Order) => Promise<Outcome<PixCharge>>
  readPix: () => Promise<Outcome<PixStatus>>
  changePlan: (plan: Plan) => Promise<Outcome<null>>
  keepPlan: () => Promise<Outcome<null>>
  payWithPixFromNowOn: () => Promise<Outcome<null>>
  payWithCardFromNowOn: (card: CardData) => Promise<Outcome<null, 'refused'>>
  stopRenewal: () => Promise<Outcome<null>>
  /** Ends the subscription today and gives everything back. */
  askRefund: () => Promise<Outcome<null, 'too-late'>>
  renewAgain: () => Promise<Outcome<null>>
}

/** The computers that use the skills. */
export type DeviceBackend = {
  /** Waits for the command to run somewhere; null when it was not seen yet. */
  findRequest: () => Promise<Outcome<DeviceRequest | null>>
  /** Says that the computer showing this code is waiting for the person signed in here. */
  claimRequest: (code: string) => Promise<Outcome<null, 'expired-code'>>
  /** Lets in the computer that `findRequest` showed. */
  allow: (requestId: string) => Promise<Outcome<Device>>
  deny: () => Promise<Outcome<null>>
  disconnect: (id: string) => Promise<Outcome<null>>
  reconnect: (id: string) => Promise<Outcome<null>>
  sendCommandByEmail: () => Promise<Outcome<null>>
}

/** What the person already looked at. */
export type LibraryBackend = {
  markOpened: (skills: readonly string[]) => Promise<void>
  setFavorite: (skill: string, isFavorite: boolean) => Promise<void>
}

export type HelpBackend = {
  sendMessage: (data: {
    topic: HelpTopic
    message: string
    email: string
  }) => Promise<Outcome<HelpTicket>>
}

export type Backend = {
  account: AccountBackend
  billing: BillingBackend
  devices: DeviceBackend
  library: LibraryBackend
  help: HelpBackend
  /** The current session, for useSyncExternalStore: the same object until something changes. */
  readSession: () => Session | null
  readState: () => SessionState
  /** Asks again who is signed in. */
  refresh: () => Promise<void>
  subscribe: (listener: () => void) => () => void
}

export type MailKind =
  | 'account-deleted'
  | 'confirm-account'
  | 'connect-command'
  | 'email-changed'
  | 'help-received'
  | 'new-email-link'
  | 'new-password-link'
  | 'payment-failed'
  | 'receipt'
  | 'refund'
  | 'renewal-notice'
  | 'security-change'
  | 'sign-in-link'
  | 'skill-news'
  | 'subscription-canceled'
  | 'subscription-ended'

/** A message the local site kept in its own inbox instead of sending. */
export type LocalMail = {
  id: string
  kind: MailKind
  to: string
  subject: string
  sentOn: string
}
