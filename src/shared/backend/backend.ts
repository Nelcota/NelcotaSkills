import type { Backend } from '#contract'

import { demoBackend } from './demo-backend'
import { serverBackend } from './server-backend'

/** The tests and the mockup run without a server: what they do stays in the browser. */
export const isDemo = import.meta.env['VITE_BACKEND'] === 'demo'

/** The one place that says who answers the screens. No screen knows which one it is. */
export const backend: Backend = isDemo ? demoBackend : serverBackend
