import { createServerFn } from '@tanstack/react-start'
import { staticFunctionMiddleware } from '@tanstack/start-static-server-functions'

import { z } from '#contract'

import { readSkillLinks, readSkillViews } from './server/skill.server'

/** Every skill with its example, resolved during the build and saved as JSON. */
export const getSkills = createServerFn({ method: 'GET' })
  .middleware([staticFunctionMiddleware])
  .validator(z.void())
  .handler(() => readSkillViews())

/** Only the names, for the menu of every page. */
export const getSkillLinks = createServerFn({ method: 'GET' })
  .middleware([staticFunctionMiddleware])
  .validator(z.void())
  .handler(() => readSkillLinks())
