import type { FieldProblem } from '#shared/ui'

export type Credentials = {
  email: string
  password: string
}

export type CredentialProblems = {
  [Field in keyof Credentials]: FieldProblem | null
}

/** Why somebody asks for a link by e-mail: to enter without a password, or to make a new one. */
export type LinkPurpose = 'new-password' | 'sign-in'

/** What a link of an e-mail turned out to be for. */
export type LinkAnswer = {
  purpose: LinkPurpose | 'confirm-account' | 'new-email'
  email: string
}
