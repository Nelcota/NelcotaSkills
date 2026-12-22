// Elements get small numeric keys, so the CLI can name the same element across calls.

const registry = { keys: new WeakMap<Element, number>(), els: new Map<number, Element>() }

export const keyOf = (el: Element) => {
  const known = registry.keys.get(el)

  if (known !== undefined) return known


  const key = registry.els.size + 1

  registry.keys.set(el, key)
  registry.els.set(key, el)

  return key
}

export const elementOf = (key: number) => registry.els.get(key) ?? null

// A page that draws itself again takes the field away while it is being typed in.
export const wasReplaced = (key: number) => elementOf(key)?.isConnected !== true

export const resetRegistry = () => {
  registry.keys = new WeakMap()
  registry.els.clear()
}
