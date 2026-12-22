// The bare page: the same layout with every glyph and every icon of an icon-only control made transparent.
// Only paint changes, never layout, so the two captures line up pixel for pixel. Text shadows stay: a halo
// behind the letters is part of the background that makes them readable.

const BARE_ID = 'nelcota-contrast-bare'

const BARE_CSS = [
  '*, *::before, *::after, ::placeholder { -webkit-text-fill-color: transparent !important; }',
  '::placeholder { color: transparent !important; }',
  'svg text, svg text * { fill: transparent !important; stroke: transparent !important; }',
  '[data-nelcota-icon] { opacity: 0 !important; }',
  '[data-nelcota-clip] { background-image: none !important; }',
].join('\n')

export const bare = () => {
  if (document.getElementById(BARE_ID) !== null) return


  const style = document.createElement('style')

  style.id = BARE_ID
  style.textContent = BARE_CSS
  document.head.append(style)
}

export const unbare = () => document.getElementById(BARE_ID)?.remove()

const settle = (animation: Animation) => {
  const iterations = animation.effect?.getComputedTiming().iterations ?? 1

  if (iterations === Number.POSITIVE_INFINITY) {
    animation.pause()

    return
  }

  animation.finish()
}

// Anything that moves between the two captures would read as ink. Entrance animations jump to their end, endless
// ones (spinners, marquees) and videos stop where they are. Run before every pair: scrolling starts new reveals.
export const still = () => {
  for (const video of document.querySelectorAll('video')) video.pause()

  for (const animation of document.getAnimations()) settle(animation)
}
