// Short, readable selectors for the report: up to three segments, or fewer when an id anchors them.

const isReadableClass = (name: string) => !name.includes(':') && !name.includes('[') && name.length < 32

const readableClasses = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/).filter((name) => name !== '' && isReadableClass(name))

// A <form> answers with its field of that name: name="id" and name="children" hide form.id and form.children.
export const idIn = (el: Element) => el.getAttribute('id') ?? ''

export const childrenIn = (el: Element | ShadowRoot) => [...el.childNodes].filter((node) => node instanceof Element)

const segmentOf = (el: Element) => {
  const id = idIn(el)

  if (id !== '' && !/\d{3,}/.test(id)) return `#${CSS.escape(id)}`


  const base = `${el.localName}${readableClasses(el).slice(0, 2).map((name) => `.${CSS.escape(name)}`).join('')}`
  const parent = el.parentElement

  if (parent === null) return base


  const twins = childrenIn(parent).filter((child) => child.localName === el.localName)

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
