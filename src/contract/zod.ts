import { z } from 'zod'

// The CSP allows no eval, which Zod would try. Import `z` from here in browser code: the setting
// has to come before the first schema, whatever order the bundle loads its files in.
z.config({ jitless: true })

export { z }
