// Copied from kit/blank.ts by `bun run sync:kit`: edit the original, then run it again.

// A page that shows nothing at all: empty, still loading, or behind a login. Measured, it would pass as clean.
// An expression for Runtime.evaluate, so it needs nothing injected in the page.

export const SHOWS_NOTHING =
  "document.body === null || (document.body.innerText.trim() === '' && ![...document.body.querySelectorAll('img, svg, canvas, video, iframe, input, select, textarea, button, a[href], [tabindex]')].some((element) => element.checkVisibility()))"

export const BLANK_HINT = 'the page is blank: it may be empty, still loading, or behind a login'
