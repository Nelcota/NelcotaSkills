// Short, readable selectors for the report: up to three segments, or fewer when an id anchors them.

const isReadableClass = (name: string) => !name.includes(':') && !name.includes('[') && name.length < 32

const readableClasses = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/).filter((name) => name !== '' && isReadableClass(name))

const segmentOf = (el: Element) => {
  if (el.id !== '' && !/\d{3,}/.test(el.id)) return `#${CSS.escape(el.id)}`


  const base = `${el.localName}${readableClasses(el).slice(0, 2).map((name) => `.${CSS.escape(name)}`).join('')}`
  const parent = el.parentElement

  if (parent === null) return base


  const twins = [...parent.children].filter((child) => child.localName === el.localName)

  if (twins.length < 2) return base


  return `${base}:nth-of-type(${String(twins.indexOf(el) + 1)})`
}

export const selectorOf = (el: Element) => {
  const parts: string[] = []
  let current: Element | null = el

  while (current !== null && parts.length < 3) {
    const part = segmentOf(current)

    parts.unshift(part)

    if (part.startsWith('#')) break

    current = current.parentElement
  }

  return parts.join(' > ')
}
