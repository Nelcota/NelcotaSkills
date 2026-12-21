import { toAbsoluteUrl } from './site.ts'

const XML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
}

const escapeXml = (text: string) => {
  return text.replaceAll(/[&<>"']/g, (character) => XML_ENTITIES[character] ?? character)
}

/** sitemap.xml listing the given page paths with the site address in front. */
export const buildSitemap = (paths: readonly string[]) => {
  const entries = paths.map(
    (path) => `  <url><loc>${escapeXml(toAbsoluteUrl(path))}</loc></url>`,
  )

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n')
}

/** robots.txt that lets every crawler in and points it to the sitemap. */
export const buildRobots = () => {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${toAbsoluteUrl('/sitemap.xml')}`,
    '',
  ].join('\n')
}
