import { createServerFn } from '@tanstack/react-start'
import { staticFunctionMiddleware } from '@tanstack/start-static-server-functions'
import { z } from 'zod'

import { skillParamsSchema } from '#contract'

import {
  readFeaturedShowcases,
  readPreviews,
  readShowcaseViews,
} from './server/showcase.server'

/** Resolved during the build and saved as JSON next to the skill page data. */
export const getShowcases = createServerFn({ method: 'GET' })
  .middleware([staticFunctionMiddleware])
  .validator(skillParamsSchema)
  .handler(({ data }) => readShowcaseViews(data.name))

/** The examples the home page shows, picked during the build. */
export const getFeaturedShowcases = createServerFn({ method: 'GET' })
  .middleware([staticFunctionMiddleware])
  .validator(z.void())
  .handler(() => readFeaturedShowcases())

/** What each skill's result looks like, small. Only the home page asks for it. */
export const getPreviews = createServerFn({ method: 'GET' })
  .middleware([staticFunctionMiddleware])
  .validator(z.void())
  .handler(() => readPreviews())
