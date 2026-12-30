import { useNavigate } from '@tanstack/react-router'

import type { Period } from '#shared/calendar'

import type { MethodFilter, ReceiptSearch } from '../receipts.types'

const METHODS = { cartao: 'card', pix: 'pix' } as const

const toForma = (method: MethodFilter) => {
  if (method === 'all') return undefined

  return method === 'card' ? 'cartao' : 'pix'
}

/** The filters of the receipts, kept in the address. */
export const useReceiptSearch = (search: ReceiptSearch) => {
  const navigate = useNavigate()

  const change = (next: ReceiptSearch) => {
    return navigate({
      to: '/assinatura/recibos',
      search: { ...search, ...next },
      replace: true,
      resetScroll: false,
    })
  }

  return {
    method: search.forma === undefined ? ('all' as const) : METHODS[search.forma],
    choosePeriod: ({ from, to }: Period) => void change({ de: from, ate: to }),
    chooseMethod: (method: MethodFilter) => void change({ forma: toForma(method) }),
    clear: () => void change({ de: undefined, ate: undefined, forma: undefined }),
  }
}

export type ReceiptFilters = ReturnType<typeof useReceiptSearch>
