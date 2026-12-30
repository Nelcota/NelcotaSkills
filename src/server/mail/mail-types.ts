export type SecurityChange =
  | 'google-off'
  | 'google-on'
  | 'new-codes'
  | 'two-steps-off'
  | 'two-steps-on'

/** A piece of the white page of an e-mail, from the top to the bottom. */
export type MailBlock =
  | { type: 'actions'; main: MailAction; other?: MailAction }
  | { type: 'amount'; text: string }
  | { type: 'bubble'; text: string }
  | { type: 'code'; code: string }
  | { type: 'command'; text: string }
  | { type: 'day'; day: string; title: string; text: string }
  | { type: 'facts'; rows: readonly { label: string; value: string }[] }
  | { type: 'note'; text: string }
  | { type: 'text'; text: string }

type MailAction = { label: string; path: string }

export type Mail = {
  subject: string
  title: string
  blocks: readonly MailBlock[]
}
