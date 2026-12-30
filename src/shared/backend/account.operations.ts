import { createServerFn } from '@tanstack/react-start'

import { z } from '#contract'
import * as account from '#server/account'
import { exportSession } from '#server/session'
import { asPerson, asVisitor } from '#server/visits'

import {
  addressSchema,
  codeSchema,
  credentialsSchema,
  deletionSchema,
  linkRequestSchema,
  linkSchema,
  newEmailSchema,
  newPasswordSchema,
  signInSchema,
} from './backend.schema'

/** The calls about who the person is and how they get in. */

export const signUp = createServerFn({ method: 'POST' })
  .validator(credentialsSchema)
  .handler(({ data }) => asVisitor('signUp', () => account.signUp(data)))

export const confirmEmail = createServerFn({ method: 'POST' })
  .validator(codeSchema)
  .handler(({ data }) =>
    asVisitor('confirmEmail', (visit) => account.confirmEmail(visit, data)),
  )

export const sendCodeAgain = createServerFn({ method: 'POST' })
  .validator(addressSchema)
  .handler(({ data }) => asVisitor('sendCodeAgain', () => account.sendCodeAgain(data.email)))

export const signIn = createServerFn({ method: 'POST' })
  .validator(signInSchema)
  .handler(({ data }) => asVisitor('signIn', (visit) => account.signIn(visit, data)))

export const signInWithGoogle = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asVisitor('signInWithGoogle', (visit) => account.signInWithGoogle(visit)))

export const signOut = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asVisitor('signOut', (visit) => account.signOut(visit)))

export const sendEmailLink = createServerFn({ method: 'POST' })
  .validator(linkRequestSchema)
  .handler(({ data }) => asVisitor('sendEmailLink', () => account.sendEmailLink(data)))

export const openEmailLink = createServerFn({ method: 'POST' })
  .validator(linkSchema)
  .handler(({ data }) =>
    asVisitor('openEmailLink', (visit) => account.openEmailLink(visit, data)),
  )

export const setPassword = createServerFn({ method: 'POST' })
  .validator(newPasswordSchema)
  .handler(({ data }) => asVisitor('setPassword', (visit) => account.setPassword(visit, data)))

export const changeEmail = createServerFn({ method: 'POST' })
  .validator(newEmailSchema)
  .handler(({ data }) => asPerson('changeEmail', (person) => account.changeEmail(person, data)))

export const deleteAccount = createServerFn({ method: 'POST' })
  .validator(deletionSchema)
  .handler(({ data }) =>
    asPerson('deleteAccount', (person) => account.deleteAccount(person, data.password)),
  )

export const exportData = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('exportData', (person) => exportSession(person)))
