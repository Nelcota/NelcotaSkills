// Copied from kit/blank.ts by `bun run sync:kit`: edit the original, then run it again.

// A page that shows nothing at all: empty, still loading, or behind a login. Measured, it would pass as clean.
// An expression for Runtime.evaluate, so it needs nothing injected in the page.

const CONTROLS = 'img, svg, canvas, video, iframe, object, embed, input, select, textarea, button, a[href], [tabindex]'

// Open shadow roots are read like the page itself. A closed one cannot be read: a custom element with a size counts as content.
export const SHOWS_NOTHING = `(() => {
  const hasText = (element) => [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim() !== '')
  const isClosedWidget = (element) => element.localName.includes('-') && element.matches(':defined') && element.shadowRoot === null && element.getBoundingClientRect().height > 0
  const shows = (element) =>
    (element.shadowRoot !== null && [...element.shadowRoot.querySelectorAll('*')].some(shows)) ||
    ((hasText(element) || element.matches('${CONTROLS}') || isClosedWidget(element)) && element.checkVisibility({ visibilityProperty: true }))

  return document.body === null || ![document.body, ...document.body.querySelectorAll('*')].some(shows)
})()`

export const BLANK_HINT = 'the page is blank: it may be empty, still loading, or behind a login'
