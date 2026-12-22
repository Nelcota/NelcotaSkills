// Short, readable selectors for the report, and signatures that group instances of one component.

// State and variant classes: two items that differ only by these are the same component.
const STATE_CLASS = /^(?:is-|has-)|active|current|selected|open|focus|hover|disabled|checked|expanded|pressed/i

// Utility classes with a variant prefix (hover:, md:) or arbitrary values add noise to a selector.
const isReadableClass = (name: string) => !name.includes(':') && !name.includes('[') && name.length < 40

const classesOf = (el: Element) => (el.getAttribute('class') ?? '').split(/\s+/).filter((name) => name !== '' && isReadableClass(name))

const stableClasses = (el: Element) => classesOf(el).filter((name) => !STATE_CLASS.test(name))

export const signature = (el: Element) => [el.localName, ...stableClasses(el).slice(0, 3)].join('.')

// A <form> answers with its field of that name: name="id" and name="children" hide form.id and form.children.
export const idIn = (el: Element) => el.getAttribute('id') ?? ''

export const childrenIn = (el: Element | ShadowRoot) => [...el.childNodes].filter((node) => node instanceof Element)

const segment = (el: Element) => {
  const id = idIn(el)

  if (id !== '' && !/\d{3,}/.test(id)) return `#${CSS.escape(id)}`


  const classes = classesOf(el).slice(0, 2).map((name) => `.${CSS.escape(name)}`).join('')
  const base = `${el.localName}${classes}`
  const parent = el.parentElement

  if (parent === null) return base


  const twins = childrenIn(parent).filter((child) => child.localName === el.localName && child.className === el.className)

  if (twins.length < 2) return base


  return `${base}:nth-of-type(${childrenIn(parent).filter((child) => child.localName === el.localName).indexOf(el) + 1})`
}

// Up to three levels, stopping at an id; a shadow boundary shows as ">>".
export const describe = (el: Element): string => {
  const parts: string[] = []
  let current = el

  for (let level = 0; level < 3; level += 1) {
    const part = segment(current)

    parts.unshift(part)

    if (part.startsWith('#')) break


    const parentEl = current.parentElement

    if (parentEl === null) {
      const root = current.getRootNode()

      return root instanceof ShadowRoot ? `${describe(root.host)} >> ${parts.join(' > ')}` : parts.join(' > ')
    }

    current = parentEl
  }

  return parts.join(' > ')
}

// The same component wherever it repeats: tags and stable classes of the element and two ancestors, no positions.
export const signaturePath = (el: Element) => {
  const parts = [signature(el)]
  let current = el.parentElement

  while (current !== null && parts.length < 3 && current !== document.body) {
    parts.unshift(signature(current))
    current = current.parentElement
  }

  return parts.join(' > ')
}
