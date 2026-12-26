// The same files global.css loads through Fontsource: Vite gives both references one hashed URL.
import geistMonoUrl from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url'
import geistUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'

const preloadFont = (href: string) => ({
  rel: 'preload',
  as: 'font',
  type: 'font/woff2',
  href,
  crossOrigin: 'anonymous' as const,
})

/** What the first screen needs before the stylesheet would ask for it: the Latin fonts. */
export const CRITICAL_ASSET_LINKS = [preloadFont(geistUrl), preloadFont(geistMonoUrl)]
