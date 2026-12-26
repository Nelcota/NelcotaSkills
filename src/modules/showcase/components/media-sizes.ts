/**
 * How wide a screenshot shows, for the browser to pick a width from its srcset: half the tray from
 * xl (80rem) up, and the whole width below.
 */
export const TILE_SIZES = '(min-width: 80rem) 40rem, 100vw'

/** A phone screenshot beside its pair. */
export const TALL_SIZES = '(min-width: 64rem) 24rem, 50vw'

/** The slider, as wide as the tray lets it be. */
export const COMPARE_SIZES = '(min-width: 80rem) 78rem, 100vw'

/** The home page's stage, where the picture runs off the right edge. */
export const STAGE_SIZES = '(min-width: 80rem) 48rem, 100vw'

export const TALL_STAGE_SIZES = '(min-width: 80rem) 20.625rem, 14.375rem'

/** The image viewer's width, as its dialog sets it. */
export const VIEWER_SIZES = 'min(94vw, 80rem)'
