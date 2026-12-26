import { createServerFn } from '@tanstack/react-start'
import { staticFunctionMiddleware } from '@tanstack/start-static-server-functions'
import { z } from 'zod'

import { readHome, readSkillsMenu } from './server/catalog.server'

/**
 * Resolved during the build and saved as JSON, so the static site needs no server. The Start
 * compiler swaps the handler for a call to that JSON in the browser and drops the server import.
 * Only the home page loads the whole catalog.
 */
export const getHome = createServerFn({ method: 'GET' })
  .middleware([staticFunctionMiddleware])
  .validator(z.void())
  .handler(() => readHome())

/** The names in the navbar menu and the footer, loaded by the root route for every page. */
export const getSkillsMenu = createServerFn({ method: 'GET' })
  .middleware([staticFunctionMiddleware])
  .validator(z.void())
  .handler(() => readSkillsMenu())
