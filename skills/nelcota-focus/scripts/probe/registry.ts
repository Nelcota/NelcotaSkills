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

// A page that draws itself again takes the element away while it is being read.
export const wasReplaced = (key: number) => elementOf(key)?.isConnected !== true

// The element that many steps above it, through shadow roots; null past the top.
export const ancestorOf = (key: number, steps: number) => {
  let current = elementOf(key)

  for (let step = 0; step < steps && current !== null; step += 1) {
    const root = current.getRootNode()

    current = current.parentElement ?? (root instanceof ShadowRoot ? root.host : null)
  }

  return current
}

export const resetRegistry = () => {
  registry.keys = new WeakMap()
  registry.els.clear()
}
