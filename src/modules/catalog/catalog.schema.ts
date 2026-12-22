import { z } from 'zod'

/** The catalog's part of the address. A value it does not understand is dropped, never an error. */
export const catalogSearchSchema = z.object({
  busca: z.string().optional().catch(undefined),
  tema: z.string().optional().catch(undefined),
  todas: z.literal(true).optional().catch(undefined),
})
