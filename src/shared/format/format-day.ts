import { t } from '#shared/i18n'

/**
 * A day such as "24 dez 2026", from YYYY-MM-DD. Written from the catalog, not by Intl: the build
 * and the browser may carry different locale data, and the page must read the same in both.
 */
export const formatDay = (day: string) => {
  const [year = '', month = '', date = ''] = day.split('-')
  const name = t('format.months').split(' ')[Number(month) - 1]

  if (name === undefined) return day

  return `${Number(date)} ${name} ${year}`
}
