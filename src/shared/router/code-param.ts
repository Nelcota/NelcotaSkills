import { z } from '#contract'

/**
 * A code in the address, such as ?numero=1043. The router reads one made only of digits as a
 * number, and an address typed or sent by e-mail has no quotes around it.
 */
export const codeParamSchema = z.union([z.string(), z.number().transform(String)]).catch('')
