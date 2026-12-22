// Shapes the probe returns to the CLI. Types only: this file is never injected into the page.

export type Box = { x: number; y: number; w: number; h: number }

// shown: on screen and nothing covers it. partly / covered: something fixed or sticky sits over some / all of it.
// hidden: focused but not drawn (zero size, opacity 0, visibility). offscreen: focused outside the viewport.
export type Visibility = 'shown' | 'partly' | 'covered' | 'hidden' | 'offscreen'

export type Snap = {
  key: number
  sel: string
  tag: string
  tabindex: number
  box: Box
  // Where to draw its badge on the screenshot, taken at the top of the page.
  mark: Box
  // The area where the focus indicator should appear, in page coordinates: the element, or for a hidden
  // input its label or parent. null when it is off screen and cannot be captured.
  clip: Box | null
  vis: Visibility
  cover: string | null
  // What widens the page when focus had to scroll it sideways to reach the element; null when it did not.
  side: string | null
  // The container whose overflow cuts the element's outline; null when the outline is whole or there is none.
  ringClip: string | null
}

export type StaticRule = 'unreachable' | 'positive-tabindex'

export type StaticFinding = { rule: StaticRule; key: number; sel: string; cause: string | null; box: Box }

// A focusable element that is no native control; role is empty when it has none.
export type Handmade = { key: number; sel: string; role: string }

export type OrderCause = { sel: string; decl: string }

export type OpenedKind = 'modal' | 'dialog' | 'menu' | 'popup'

export type Opened = { key: number; sel: string; kind: OpenedKind; native: boolean; items: number }

// The position of the focused element among the tab stops, -1 when it is not one of them, and how many there are.
export type Place = { index: number; count: number }

export type Removers = { n: number; els: string[] }
