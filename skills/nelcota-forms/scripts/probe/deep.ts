// The page read through open shadow roots: a field inside a web component is a field like any other.

type Tree = Document | ShadowRoot

const shadowsIn = (root: ParentNode): ShadowRoot[] => [...root.querySelectorAll('*')].flatMap((el) => (el.shadowRoot === null ? [] : [el.shadowRoot, ...shadowsIn(el.shadowRoot)]))

const ownShadows = (root: ParentNode) => (root instanceof Element && root.shadowRoot !== null ? [root.shadowRoot, ...shadowsIn(root.shadowRoot)] : [])

// Every match under the root, those inside web components after the page's own.
export const deepAll = (root: ParentNode, selector: string): Element[] => [root, ...ownShadows(root), ...shadowsIn(root)].flatMap((part) => [...part.querySelectorAll(selector)])

// The document or shadow root an element lives in: ids and events do not cross from one to another.
export const treeOf = (el: Element): Tree => {
  const root = el.getRootNode()

  return root instanceof ShadowRoot ? root : document
}

export const allTrees = (): Tree[] => [document, ...shadowsIn(document)]

export const byId = (el: Element, id: string) => (id === '' ? null : treeOf(el).getElementById(id))

export const parentAcross = (el: Element): Element | null => {
  if (el.parentElement !== null) return el.parentElement


  const root = el.getRootNode()

  return root instanceof ShadowRoot ? root.host : null
}

export const containsAcross = (outer: Element, inner: Element) => {
  for (let current: Element | null = inner; current !== null; current = parentAcross(current)) {
    if (current === outer) return true
  }

  return false
}

export const deepActive = () => {
  let active = document.activeElement

  while (active !== null && active.shadowRoot !== null && active.shadowRoot.activeElement !== null) active = active.shadowRoot.activeElement


  return active
}
