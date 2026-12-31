import { createServerFn } from '@tanstack/react-start'

import { z } from '#contract'
import * as devices from '#server/devices'
import * as library from '#server/library'
import { asPerson } from '#server/visits'

import { favoriteSchema, idSchema, openedSchema, requestCodeSchema } from './backend.schema'

/** The calls about the computers and the skills they use. */

export const findRequest = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('findRequest', (person) => devices.findRequest(person)))

export const claimRequest = createServerFn({ method: 'POST' })
  .validator(requestCodeSchema)
  .handler(({ data }) =>
    asPerson('claimRequest', (person) => devices.claimRequest(person, data.code)),
  )

export const allow = createServerFn({ method: 'POST' })
  .validator(idSchema)
  .handler(({ data }) => asPerson('allow', (person) => devices.allow(person, data.id)))

export const deny = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('deny', (person) => devices.deny(person)))

export const disconnect = createServerFn({ method: 'POST' })
  .validator(idSchema)
  .handler(({ data }) =>
    asPerson('disconnect', (person) => devices.disconnect(person, data.id)),
  )

export const reconnect = createServerFn({ method: 'POST' })
  .validator(idSchema)
  .handler(({ data }) => asPerson('reconnect', (person) => devices.reconnect(person, data.id)))

export const sendCommandByEmail = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('sendCommandByEmail', (person) => devices.sendCommandByEmail(person)))

export const updateSkills = createServerFn({ method: 'POST' })
  .validator(z.void())
  .handler(() => asPerson('updateSkills', (person) => library.updateSkills(person)))

export const markOpened = createServerFn({ method: 'POST' })
  .validator(openedSchema)
  .handler(({ data }) =>
    asPerson('markOpened', (person) => library.markOpened(person, data.skills)),
  )

export const setFavorite = createServerFn({ method: 'POST' })
  .validator(favoriteSchema)
  .handler(({ data }) => asPerson('setFavorite', (person) => library.setFavorite(person, data)))
