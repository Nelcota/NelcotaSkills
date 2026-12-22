import { isOrder, isOrderList } from './guards.ts'
import type { Order } from './order.ts'

// The caller passes the check, and T comes from it: no call can pick a type the response does not have.
export const fetchJson = async <T>(url: string, isValid: (value: unknown) => value is T) => {
  const response = await fetch(url)
  const body: unknown = await response.json()

  if (!isValid(body)) throw new Error(`${url} answered with an unexpected shape`)


  return body
}

export const loadOrders = () => fetchJson('/api/orders', isOrderList)

export const loadOrder = (id: string) => fetchJson(`/api/orders/${id}`, isOrder)

export const loadDraft = (): Order | null => {
  const saved = localStorage.getItem('draft')

  if (saved === null) return null


  const draft: unknown = JSON.parse(saved)

  return isOrder(draft) ? draft : null
}

export const loadCurrency = async () => {
  const response = await fetch('/api/settings')
  const settings: unknown = await response.json()
  const currency: unknown = typeof settings === 'object' && settings !== null ? Reflect.get(settings, 'currency') : undefined

  return typeof currency === 'string' ? currency : 'BRL'
}
