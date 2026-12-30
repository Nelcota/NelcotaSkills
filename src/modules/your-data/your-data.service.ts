import type { Session } from '#shared/backend'
import { documentKind } from '#shared/format'
import { t } from '#shared/i18n'

import type { KeptItem } from './your-data.types'

const list = new Intl.ListFormat('pt-BR')

const BILLING = { why: 'legal.keepNameWhy', until: null } as const

const photoOf = ({ account }: Session): KeptItem[] => {
  if ((account.photo ?? null) === null) return []

  return [
    {
      id: 'photo',
      label: t('yourData.photo'),
      value: t('yourData.photoSent'),
      why: 'yourData.photoWhy',
      until: 'yourData.photoTime',
      action: 'yourData.change',
      to: '/configuracoes',
    },
  ]
}

const personOf = ({ email, name, document }: Session['account']): KeptItem[] => {
  const items: KeptItem[] = [
    {
      id: 'email',
      label: t('yourData.email'),
      value: email,
      why: 'legal.keepLoginWhy',
      until: 'legal.keepLoginTime',
      action: 'yourData.change',
      to: '/assinatura/email',
    },
  ]

  if (name !== null) {
    items.push({
      ...BILLING,
      id: 'name',
      label: t('yourData.name'),
      value: name,
      action: 'yourData.change',
      to: '/configuracoes',
    })
  }

  if (document !== null) {
    items.push({
      ...BILLING,
      id: 'document',
      label: documentKind(document),
      value: document,
      action: 'yourData.fix',
      to: '/ajuda',
    })
  }

  return items
}

const cardOf = ({ subscription }: Session): KeptItem[] => {
  const method = subscription?.method

  if (method?.kind !== 'card') return []

  return [
    {
      id: 'card',
      label: t('yourData.card'),
      value: t('billing.card', { digits: method.lastDigits }),
      why: 'legal.keepCardWhy',
      until: 'legal.keepCardTime',
      action: 'yourData.change',
      to: '/assinatura',
    },
  ]
}

const devicesOf = ({ devices }: Session): KeptItem[] => {
  if (devices.length === 0) return []

  return [
    {
      id: 'devices',
      label: t(devices.length === 1 ? 'yourData.device' : 'yourData.devices'),
      value: list.format(devices.map(({ name }) => name)),
      why: 'legal.keepComputerWhy',
      until: 'legal.keepComputerTime',
      action: 'yourData.see',
      to: '/assinatura',
    },
  ]
}

const accessOf = ({ accesses = [] }: Session): KeptItem[] => {
  const [first] = accesses
  const count = accesses.length

  if (first === undefined) return []

  return [
    {
      id: 'access',
      label: t('yourData.access'),
      value: count === 1 ? first.place : t('yourData.manyPlaces', { count }),
      why: 'legal.keepAccessWhy',
      until: 'legal.keepAccessTime',
      action: 'yourData.see',
      to: '/configuracoes',
    },
  ]
}

/** Everything kept about the person. What is not kept is left out, instead of shown empty. */
export const listKept = (session: Session): KeptItem[] => {
  return [
    ...personOf(session.account),
    ...photoOf(session),
    ...cardOf(session),
    ...devicesOf(session),
    ...accessOf(session),
  ]
}

const countOf = (count: number, one: 'yourData.oneReceipt' | 'yourData.oneDevice') => {
  if (count === 1) return t(one)

  return t(one === 'yourData.oneReceipt' ? 'yourData.manyReceipts' : 'yourData.manyDevices', {
    count,
  })
}

/** What goes in the file the person downloads. */
export const listExported = ({ receipts, devices }: Session) => {
  return [
    t('yourData.exportAccount'),
    ...(receipts.length === 0 ? [] : [countOf(receipts.length, 'yourData.oneReceipt')]),
    ...(devices.length === 0 ? [] : [countOf(devices.length, 'yourData.oneDevice')]),
  ]
}
