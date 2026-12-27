/**
 * How wide a screenshot shows, for the browser to pick a width from its srcset: half the tray from
 * xl (80rem) up, and the whole width below.
 */
export const TILE_SIZES = '(min-width: 80rem) 40rem, 100vw'

/** A phone screenshot beside its pair. */
export const TALL_SIZES = '(min-width: 64rem) 24rem, 50vw'

/** The slider, as wide as the tray lets it be. */
export const COMPARE_SIZES = '(min-width: 80rem) 78rem, 100vw'

/** Two phone screens sharing the home page's stage. */
export const PHONE_STAGE_SIZES = '(min-width: 80rem) 39rem, 50vw'

/** The small look at a skill in the catalog. */
export const PREVIEW_SIZES = '(min-width: 64rem) 25rem, 100vw'

/** The large tile of the mosaic, which shows a part of its picture. */
export const LARGE_PREVIEW_SIZES = '(min-width: 80rem) 66rem, 190vw'

/** The image viewer's width, as its dialog sets it. */
export const VIEWER_SIZES = 'min(94vw, 80rem)'
