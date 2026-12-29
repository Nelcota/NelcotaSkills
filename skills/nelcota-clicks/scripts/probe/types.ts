// What the page tells the script. Types only: this file is not sent to the page.

// control: a link, a button or something with such a role. lookalike: only the hand cursor says it can be clicked.
export type Thing = {
  // The same on every load of the page, so each load finds its own copy.
  id: string
  key: number
  kind: 'control' | 'lookalike'
  name: string
  where: string
  // Equal for things drawn from the same code: the rows of a list, the items of a menu.
  group: string
  href: string | null
  rawHref: string | null
  // It folds a list, or it is a link with a small button beside it that does.
  hasList: boolean
  isSelected: boolean
}

export type Spot = { x: number; y: number } | { by: 'modal' | 'control' | 'other'; cover: string }

// What is different from the moment before the click. own: in the thing itself; paint is only how it looks.
export type Change = { elsewhere: string | null; own: 'state' | 'paint' | null; hasScrolled: boolean; said: string[] }
