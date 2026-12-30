import { createServerFn } from '@tanstack/react-start'

import { z } from '#contract'
import * as account from '#server/account'
import { asPerson } from '#server/visits'

import {
  accessSchema,
  identitySchema,
  nameSchema,
  phoneCodeSchema,
  photoSchema,
  settingsSchema,
} from './backend.schema'

/** The calls of the settings page: the profile, the protection and where the account is open. */

export const saveName = createServerFn({ method: 'POST' })
  .validator(nameSchema)
  .handler(({ data }) => asPerson('saveName', (person) => account.saveName(person, data.name)))

export const savePhoto = createServerFn({ method: 'POST' })
  .validator(photoSchema)
  .handler(({ data }) =>
    asPerson('savePhoto', (person) => account.savePhoto(person, data.photo)),
  )

export const saveSettings = createServerFn({ method: 'POST' })
  .validator(settingsSchema)
  .handler(({ data }) =>
    asPerson('saveSettings', (person) => account.saveSettings(person, data)),
  )

export const connectGoogle = createServerFn({ method: 'POST' })
  .validator(identitySchema)
  .handler(({ data }) =>
    asPerson('connectGoogle', (person) => account.connectGoogle(person, data.password)),
  )

export const disconnectGoogle = createServerFn({ method: 'POST' })
  .validator(identitySchema)
  .handler(({ data }) =>
    asPerson('disconnectGoogle', (person) => account.disconnectGoogle(person, data.password)),
  )

export const startTwoSteps = createServerFn({ method: 'POST' })
  .validator(identitySchema)
  .handler(({ data }) =>
    asPerson('startTwoSteps', (person, visit) =>
      account.startTwoSteps(visit, person, data.password),
    ),
  )

export const confirmTwoSteps = createServerFn({ method: 'POST' })
  .validator(phoneCodeSchema)
  .handler(({ data }) =>
    asPerson('confirmTwoSteps', (person, visit) =>
      account.confirmTwoSteps(visit, person, data.code),
    ),
  )

export const stopTwoSteps = createServerFn({ method: 'POST' })
  .validator(identitySchema)
  .handler(({ data }) =>
    asPerson('stopTwoSteps', (person, visit) =>
      account.stopTwoSteps(visit, person, data.password),
    ),
  )

export const renewRecoveryCodes = createServerFn({ method: 'POST' })
  .validator(identitySchema)
  .handler(({ data }) =>
    asPerson('renewRecoveryCodes', (person, visit) =>
      account.renewRecoveryCodes(visit, person, data.password),
    ),
  )

export const leaveAccess = createServerFn({ method: 'POST' })
  .validator(accessSchema)
  .handler(({ data }) =>
    asPerson('leaveAccess', (person) => account.leaveAccess(person, data.id)),
  )

export const leaveOthers = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('leaveOthers', (person) => account.leaveOthers(person)))
