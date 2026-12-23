// Shapes the probe returns to the CLI. Types only: this file is never injected into the page.

export type Box = { x: number; y: number; w: number; h: number }

export type Paint = { r: number; g: number; b: number; a: number }

// text: words in the page. value / placeholder: what a field shows. icon: an icon-only control's picture, or an
// icon font. field: the edge of an input, select or textarea. picture: any other image, drawing or canvas.
export type Kind = 'text' | 'svg-text' | 'value' | 'placeholder' | 'icon' | 'field' | 'picture'

// says: it carries meaning, by its alt, its label or its place in a control. source: where its colors are written.
export type PictureInfo = { lone: boolean; says: boolean; drawing: boolean; source: string | null }

// One text as a printer gets it.
export type Printed = { key: number; sel: string; color: Paint; paper: Paint; size: number; weight: number }

// inline: the background is in the element's own style attribute, as a color that comes from data is.
export type Back = { sel: string; inline: boolean }

export type Fade = { value: number; sel: string }

export type Side = 'top' | 'right' | 'bottom' | 'left'

// How much of an element something unrelated to it is painted over.
export type Cover = 'none' | 'some' | 'all'

export type Border = { side: Side; width: number; color: Paint }

// One element as it is on screen now. boxes are in viewport pixels and lie wholly inside the viewport.
// paint is null when only the pixels can tell the color: icons, gradient text, blend modes.
export type Seen = {
  key: number
  kind: Kind
  sel: string
  boxes: Box[]
  paint: Paint | null
  size: number
  weight: number
  borders: Border[]
  // Opacity under 1 on the element or an ancestor: the nearest such element and the opacity it all adds up to.
  fade: Fade | null
  // Its boxes also hold the ink of another element, or something is drawn over them: the ink has to be told apart.
  shadow: boolean
  shared: boolean
  cover: Cover
  picture: PictureInfo | null
  back: Back | null
}
