import { t } from '#shared/i18n'

import type { Paper, PaperRow } from './paper.types'

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
}

const escapeHtml = (text: string) =>
  text.replaceAll(/[&<>"]/g, (mark) => ENTITIES[mark] ?? mark)

const tag = (name: string, content: string) => `<${name}>${content}</${name}>`

const line = (text: string | null, name = 'p') =>
  text === null ? '' : tag(name, escapeHtml(text))

const row = (cells: readonly string[]) => {
  return tag('tr', cells.map((cell) => line(cell, 'td')).join(''))
}

const table = (rows: readonly (readonly string[])[]) => {
  return rows.length === 0 ? '' : tag('table', rows.map(row).join(''))
}

const factRows = (facts: readonly PaperRow[]) => facts.map(({ label, value }) => [label, value])

/** What the company still has to fill, marked in the file as it is in the page. */
export const COMPANY_GAPS = [
  'paper.companyId',
  'paper.companyAddress',
  'paper.companyEmail',
] as const

const partiesOf = ({ company, person }: Paper) => {
  const gaps = COMPANY_GAPS.map((key) => line(t('ui.toDefine', { what: t(key) })))

  return [
    line(company, 'h2'),
    line(t('paper.company')),
    ...gaps,
    line(person.label, 'h2'),
    ...person.lines.map((text) => line(text)),
  ].join('')
}

const clausesOf = ({ clauses }: Paper) => {
  const items = clauses.map(({ title, strong, text, gap }) => {
    const missing = gap === null ? null : t('ui.toDefine', { what: t(gap) })

    return tag('li', [line(title, 'h2'), line(strong), line(text), line(missing)].join(''))
  })

  return items.length === 0 ? '' : tag('ol', items.join(''))
}

const paperOf = (paper: Paper) => {
  const { title, id, refund, lines, total, facts, acceptance, note } = paper
  const parts = [
    line(t('app.name')),
    line(title, 'h1'),
    line(id === null ? null : t('paper.number', { id })),
    partiesOf(paper),
    refund === null ? '' : line(`${refund.title} ${refund.text}`),
    table(lines.map(({ what, period, amount }) => [what, period, amount])),
    table(total === null ? [] : [[total.label, total.value]]),
    table(factRows(facts)),
    clausesOf(paper),
    acceptance === null ? '' : line(t('paper.acceptanceTitle'), 'h2'),
    line(acceptance),
    line(note),
  ]

  return tag('article', parts.join('\n'))
}

const STYLE = [
  'body{margin:0;background:#fcfbf8;color:#111214;font:16px/1.55 system-ui,sans-serif}',
  'article{box-sizing:border-box;max-width:794px;margin:0 auto;padding:64px}',
  'article+article{break-before:page;border-top:1px solid #cfcac2}',
  'h1{margin:8px 0 0;font-size:24px}h2{margin:28px 0 4px;font-size:16px}p{margin:0}',
  'table{width:100%;margin-top:28px;border-collapse:collapse}ol{padding-left:20px}',
  'td{padding:12px 16px 12px 0;border-bottom:1px solid #ddd8cf}',
  'td:last-child{padding-right:0;text-align:right;white-space:nowrap;font-weight:600}',
].join('')

/** One page that opens in any browser, with a sheet for each receipt or contract. */
export const toPaperFile = (name: string, papers: readonly Paper[]) => {
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width">',
    line(name, 'title'),
    tag('style', STYLE),
  ].join('')
  const body = papers.map(paperOf).join('\n')

  return {
    name: `${name}.html`,
    type: 'text/html',
    text: `<!doctype html><html lang="${t('app.language')}"><head>${head}</head><body>${body}</body></html>`,
  }
}
