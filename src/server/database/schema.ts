import {
  boolean,
  customType,
  date,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

import type {
  AssistantName,
  EmailLinkPurpose,
  HelpTopic,
  MailKind,
  Plan,
  Settings,
} from '#contract'

import { user } from './auth-schema.ts'

const bytes = customType<{ data: Uint8Array }>({ dataType: () => 'bytea' })

const at = (name: string) => timestamp(name, { withTimezone: true })

const ownerId = () => text('user_id').references(() => user.id)

export const customer = pgTable('customer', {
  userId: ownerId().primaryKey(),
  name: text(),
  document: text(),
  settings: jsonb().$type<Partial<Settings>>().notNull().default({}),
  openedSkills: text('opened_skills').array().notNull().default([]),
  favoriteSkills: text('favorite_skills').array().notNull().default([]),
  skillsUpdatedAt: at('skills_updated_at'),
})

export const photo = pgTable('photo', {
  id: text().primaryKey(),
  userId: ownerId().notNull().unique(),
  bytes: bytes().notNull(),
})

export const emailLink = pgTable('email_link', {
  tokenHash: text('token_hash').primaryKey(),
  purpose: text().$type<EmailLinkPurpose>().notNull(),
  email: text().notNull(),
  userId: ownerId(),
  expiresAt: at('expires_at').notNull(),
  usedAt: at('used_at'),
})

export const rateLimit = pgTable('rate_limit', {
  key: text().primaryKey(),
  count: integer().notNull(),
  resetsAt: at('resets_at').notNull(),
})

type MethodKind = 'card' | 'pix'

export const subscription = pgTable('subscription', {
  userId: ownerId().primaryKey(),
  status: text().$type<'active' | 'canceled' | 'ended' | 'past-due'>().notNull(),
  plan: text().$type<Plan>().notNull(),
  price: integer().notNull(),
  startedOn: date('started_on').notNull(),
  nextChargeOn: date('next_charge_on').notNull(),
  usableUntil: date('usable_until').notNull(),
  refundUntil: date('refund_until'),
  graceUntil: date('grace_until'),
  method: text().$type<MethodKind>().notNull(),
  cardDigits: text('card_digits'),
  cardToken: text('card_token'),
  nextPlan: text('next_plan').$type<Plan>(),
  remindedFor: date('reminded_for'),
})

export const purchase = pgTable('purchase', {
  id: text().primaryKey(),
  userId: ownerId(),
  plan: text().$type<Plan>().notNull(),
  name: text().notNull(),
  document: text().notNull(),
  email: text().notNull(),
  couponCode: text('coupon_code'),
  discount: integer().notNull().default(0),
  total: integer().notNull(),
  method: text().$type<MethodKind>().notNull(),
  cardDigits: text('card_digits'),
  cardToken: text('card_token'),
  status: text()
    .$type<'expired' | 'paid' | 'refused' | 'waiting'>()
    .notNull()
    .default('waiting'),
  renewsOn: date('renews_on'),
  createdAt: at('created_at').notNull().defaultNow(),
  expiresAt: at('expires_at'),
})

export const paymentNotice = pgTable('payment_notice', {
  id: text().primaryKey(),
  purchaseId: text('purchase_id').notNull(),
  receivedAt: at('received_at').notNull().defaultNow(),
})

export const receipt = pgTable('receipt', {
  id: text().primaryKey(),
  userId: ownerId(),
  purchaseId: text('purchase_id').notNull(),
  paidOn: date('paid_on').notNull(),
  plan: text().$type<Plan>().notNull(),
  total: integer().notNull(),
  discountCode: text('discount_code'),
  discount: integer().notNull().default(0),
  method: text().$type<MethodKind>().notNull(),
  cardDigits: text('card_digits'),
  refundedOn: date('refunded_on'),
  periodEndsOn: date('period_ends_on').notNull(),
  nextChargeOn: date('next_charge_on'),
  payerName: text('payer_name').notNull(),
  payerDocument: text('payer_document').notNull(),
  payerEmail: text('payer_email').notNull(),
})

export const coupon = pgTable('coupon', {
  code: text().primaryKey(),
  percent: integer().notNull(),
  isYearlyOnly: boolean('is_yearly_only').notNull().default(false),
  expiresOn: date('expires_on'),
})

const computer = {
  name: text().notNull(),
  system: text().notNull(),
  kind: text().$type<'desktop' | 'laptop'>().notNull(),
  assistants: text().array().$type<AssistantName[]>().notNull(),
}

export const device = pgTable('device', {
  id: text().primaryKey(),
  userId: ownerId().notNull(),
  ...computer,
  isConnected: boolean('is_connected').notNull().default(true),
  tokenHash: text('token_hash'),
  createdAt: at('created_at').notNull().defaultNow(),
  seenAt: at('seen_at').notNull().defaultNow(),
})

export const deviceRequest = pgTable('device_request', {
  id: text().primaryKey(),
  secretHash: text('secret_hash').notNull(),
  code: text().notNull(),
  ...computer,
  userId: ownerId(),
  status: text()
    .$type<'allowed' | 'denied' | 'done' | 'waiting'>()
    .notNull()
    .default('waiting'),
  deviceId: text('device_id'),
  expiresAt: at('expires_at').notNull(),
})

export const helpTicket = pgTable('help_ticket', {
  id: text().primaryKey(),
  userId: ownerId(),
  topic: text().$type<HelpTopic>().notNull(),
  message: text().notNull(),
  email: text().notNull(),
  answerBy: date('answer_by').notNull(),
  createdAt: at('created_at').notNull().defaultNow(),
})

export const billingDay = pgTable('billing_day', {
  day: date().primaryKey(),
  doneAt: at('done_at').notNull().defaultNow(),
})

export const localMail = pgTable('local_mail', {
  id: text().primaryKey(),
  sentTo: text('sent_to').notNull(),
  kind: text().$type<MailKind>().notNull(),
  subject: text().notNull(),
  html: text().notNull(),
  createdAt: at('created_at').notNull().defaultNow(),
})

export const localClock = pgTable('local_clock', {
  id: integer().primaryKey().default(1),
  daysAhead: integer('days_ahead').notNull().default(0),
})
