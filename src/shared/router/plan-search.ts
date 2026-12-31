import { useSearch } from '@tanstack/react-router'

import { z } from '#contract'

/** The yearly plan chosen beside the price follows the person to the payment: ?plano=anual. */
export const planSearchSchema = z.object({
  plano: z.literal('anual').optional().catch(undefined),
})

type PlanSearch = { plano?: 'anual' }

/** The plan in the address, ready to pass on to the next page. */
export const usePlanSearch = (): PlanSearch => {
  const { plano } = useSearch({ strict: false })

  return plano === 'anual' ? { plano } : {}
}
