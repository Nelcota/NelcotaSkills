import { t } from '#shared/i18n'

import type { Mail, MailBlock } from './mail-types.ts'

// Mail readers know little of today's CSS: tables hold the layout and each tag carries its style.
const GRAPHITE = '#151515'
const CREAM = '#f3f1ec'
const INK = '#111214'
const MUTED = '#55524c'
const EDGE = '#dedad2'
const ORANGE = '#ec7c42'
const FONT = "font-family:Geist,'Segoe UI',Arial,Helvetica,sans-serif"
const MONO = "font-family:'Geist Mono',Consolas,Menlo,monospace"

const HALF = 3

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/** Names and messages are written by people: none of it may become a tag. */
const escapeHtml = (text: string) => {
  return text.replaceAll(/[&<>"']/g, (character) => ESCAPES[character] ?? character)
}

const paragraph = (text: string, style: string) => {
  return `<p style="margin:0;${FONT};${style}">${escapeHtml(text)}</p>`
}

const table = (rows: string, style = '') => {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;${style}">${rows}</table>`
}

type BlockOf<Type extends MailBlock['type']> = Extract<MailBlock, { type: Type }>

const renderCode = ({ code }: BlockOf<'code'>) => {
  const cells = Array.from(code, (digit, index) => {
    const gap = index === HALF ? '<td width="14"></td>' : ''

    return `${gap}<td align="center" width="44" height="60" style="background:${CREAM};border-radius:8px;${MONO};font-size:28px;font-weight:500;color:${INK}">${escapeHtml(digit)}</td>`
  })

  return `<table role="presentation" align="center" cellpadding="0" cellspacing="5"><tr>${cells.join('')}</tr></table>`
}

const renderFacts = ({ rows }: BlockOf<'facts'>) => {
  const lines = rows.map(({ label, value }) => {
    const cell = `padding:10px 0;border-bottom:1px solid ${EDGE};${FONT};font-size:16px`

    return `<tr><td style="${cell};color:${MUTED}">${escapeHtml(label)}</td><td align="right" style="${cell};color:${INK};font-weight:500">${escapeHtml(value)}</td></tr>`
  })

  return table(lines.join(''))
}

const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })

const renderDay = ({ day, title, text }: BlockOf<'day'>) => {
  const month = MONTH.format(new Date(`${day}T00:00:00Z`))
  const leaf = [
    `<tr><td align="center" style="background:${ORANGE};padding:6px;${FONT};font-size:15px;font-weight:600;color:${INK};text-transform:capitalize">${month}</td></tr>`,
    `<tr><td align="center" style="padding:12px 6px;${FONT};font-size:44px;line-height:1;color:${INK}">${String(Number(day.slice(-2)))}</td></tr>`,
  ].join('')

  return table(
    `<tr><td width="112">${table(leaf, `border:1px solid ${EDGE};border-radius:12px;overflow:hidden`)}</td><td style="padding-left:22px">${paragraph(title, `font-size:24px;line-height:1.25;color:${INK}`)}${paragraph(text, `padding-top:4px;font-size:16px;color:${MUTED}`)}</td></tr>`,
  )
}

const button = (label: string, url: string) => {
  return table(
    `<tr><td align="center" style="background:${INK};border-radius:26px"><a href="${escapeHtml(url)}" target="_top" style="display:block;padding:15px 24px;${FONT};font-size:16px;font-weight:500;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a></td></tr>`,
  )
}

const renderActions = ({ main, other }: BlockOf<'actions'>, site: string) => {
  const first = button(main.label, site + main.path)

  if (other === undefined) return first

  return `${first}<p style="margin:14px 0 0;text-align:center;${FONT};font-size:16px"><a href="${escapeHtml(site + other.path)}" target="_top" style="color:${INK}">${escapeHtml(other.label)}</a></p>`
}

const renderCommand = ({ text }: BlockOf<'command'>) => {
  return table(
    `<tr><td style="background:${GRAPHITE};border-radius:12px;padding:20px;${MONO};font-size:16px;color:#ffffff"><span style="color:${ORANGE}">&gt;</span> ${escapeHtml(text)}</td></tr>`,
  )
}

const renderBubble = ({ text }: BlockOf<'bubble'>) => {
  const words = escapeHtml(text).replaceAll('\n', '<br>')

  return `${paragraph(t('inbox.youWrote'), `text-align:right;padding-bottom:8px;font-size:15px;color:${MUTED}`)}${table(`<tr><td style="background:${CREAM};border-radius:14px;padding:16px 20px;${FONT};font-size:16px;line-height:1.5;color:${INK};word-break:break-word">${words}</td></tr>`)}`
}

type Renderers = {
  [Type in MailBlock['type']]: (block: BlockOf<Type>, site: string) => string
}

const RENDERERS: Renderers = {
  text: ({ text }) => paragraph(text, `font-size:18px;line-height:1.5;color:${MUTED}`),
  note: ({ text }) => paragraph(text, `font-size:15px;line-height:1.5;color:${MUTED}`),
  amount: ({ text }) => paragraph(text, `font-size:44px;line-height:1.1;color:${INK}`),
  code: renderCode,
  facts: renderFacts,
  day: renderDay,
  actions: renderActions,
  command: renderCommand,
  bubble: renderBubble,
}

const renderBlock = <Type extends MailBlock['type']>(
  block: BlockOf<Type> & { type: Type },
  site: string,
) => {
  const render = RENDERERS[block.type]

  return `<tr><td style="padding-top:24px">${render(block, site)}</td></tr>`
}

const renderFoot = (site: string) => {
  const company = t('inbox.companyLine', {
    company: t('mail.toDefine', { what: t('inbox.defineCompany') }),
    address: t('mail.toDefine', { what: t('inbox.defineAddress') }),
  })

  return `<p style="margin:0;text-align:center;${FONT};font-size:15px;line-height:1.7;color:${MUTED}">${escapeHtml(t('inbox.needHelp'))} <a href="${escapeHtml(site)}/ajuda" target="_top" style="color:${INK}">${escapeHtml(t('inbox.talk'))}</a><br>${escapeHtml(company)}</p>`
}

const renderTop = (title: string, site: string) => {
  return `<td bgcolor="${GRAPHITE}" style="background:${GRAPHITE};padding:32px 32px 36px"><p style="margin:0;${FONT};font-size:16px;font-weight:600;color:#ffffff"><img src="${escapeHtml(site)}/apple-touch-icon.png" width="28" height="28" alt="" style="vertical-align:middle;border-radius:6px;margin-right:10px">${escapeHtml(t('app.name'))}</p><h1 style="margin:56px 0 0;${FONT};font-size:32px;line-height:1.15;font-weight:400;color:#ffffff">${escapeHtml(title)}</h1></td>`
}

/** The whole message: a graphite top with the brand and the title, a white page and who sends it. */
export const renderMail = ({ subject, title, blocks }: Mail, site: string) => {
  const body = blocks.map((block) => renderBlock(block, site)).join('')
  const page = table(
    `<tr>${renderTop(title, site)}</tr><tr><td style="background:#ffffff;padding:12px 32px 36px">${table(body)}</td></tr>`,
    'max-width:560px;border-radius:16px;overflow:hidden',
  )

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head><body style="margin:0;background:${CREAM}">${table(`<tr><td align="center" style="padding:32px 12px">${page}<div style="padding-top:26px">${renderFoot(site)}</div></td></tr>`, `background:${CREAM}`)}</body></html>`
}
