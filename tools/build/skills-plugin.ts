import { readFile } from 'node:fs/promises'
import type { ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'

import type { Plugin, ViteDevServer } from 'vite'

import { SHOWCASE_PUBLIC_DIR, skillPath } from '#contract'
import {
  formatIssues,
  isOnSite,
  listShowcaseAssets,
  readSkills,
  resolveSkillsRoot,
  type ShowcaseAsset,
  showcaseRootOf,
  type Skill,
} from '#core'
import { buildLlmsTxt, buildRobots, buildSitemap } from '#shared/seo'

import { encodeWebp } from './encode-image.ts'

/** Reads a published file's bytes or text: a picture is encoded only when it is asked for. */
type PublicFile = () => Promise<Uint8Array | string>

// A few pictures at a time: each full-size screenshot takes tens of megabytes to encode.
const CONCURRENCY = 4

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.webp': 'image/webp',
  '.webm': 'video/webm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

const readAsset = async (asset: ShowcaseAsset): Promise<Uint8Array> => {
  if (asset.width === null) return readFile(asset.source)

  return encodeWebp(asset.source, asset.width)
}

/** The pages anyone may find by searching. The purchase and the customer area stay out. */
const OPEN_PAGES = ['/', '/gratis', '/ajuda', '/termos', '/privacidade', '/reembolso'] as const

/**
 * Every file the site publishes beside its bundle, by public path: the showcase pictures and
 * recordings, and the crawler files (sitemap, robots.txt and llms.txt for AI assistants).
 */
export const planPublicFiles = (skills: readonly Skill[]): Map<string, PublicFile> => {
  const files = new Map<string, PublicFile>()

  for (const asset of skills.flatMap((skill) => listShowcaseAssets(skill))) {
    files.set(asset.path, () => readAsset(asset))
  }

  const shown = skills.filter(isOnSite)
  const pages = [...OPEN_PAGES, ...shown.map((skill) => skillPath(skill.name))]

  files.set('sitemap.xml', () => Promise.resolve(buildSitemap(pages)))
  files.set('robots.txt', () => Promise.resolve(buildRobots()))
  files.set('llms.txt', () => Promise.resolve(buildLlmsTxt(shown)))

  return files
}

/** The Content-Type a published file is served with in development. */
export const contentTypeOf = (path: string) => {
  return CONTENT_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'
}

const CRAWLER_FILES = new Set(['sitemap.xml', 'robots.txt', 'llms.txt'])

/**
 * The published path a development request asks for, without its leading slash, or null when
 * the request is not for a file this plugin publishes (or its address cannot be decoded).
 */
export const publicPathOf = (url: string): string | null => {
  const pathname = new URL(url, 'http://dev').pathname.slice(1)

  if (!pathname.startsWith(`${SHOWCASE_PUBLIC_DIR}/`) && !CRAWLER_FILES.has(pathname)) {
    return null
  }

  try {
    return decodeURIComponent(pathname)
  } catch {
    return null
  }
}

/** True for a path inside one of the folders, compared as the operating system writes them. */
const isInside = (path: string, folders: readonly string[]) => {
  const absolute = resolve(path)

  return folders.some((folder) => absolute === folder || absolute.startsWith(folder + sep))
}

const readPlan = async (root: string) => {
  const result = await readSkills(root)

  if (!result.ok) throw new Error(`Invalid skills:\n${formatIssues(result.issues)}`)

  return planPublicFiles(result.value)
}

const send = async (response: ServerResponse, path: string, read: PublicFile) => {
  const body = await read()

  response.setHeader('Content-Type', contentTypeOf(path))
  response.setHeader('Cache-Control', 'no-cache')
  response.end(body)
}

/**
 * Development: the files are made when the browser asks for them, and an edit in skills/ or
 * showcase/ reloads the page with the new content, without restarting the server.
 */
const serveInDev = (server: ViteDevServer, root: string) => {
  const folders = [root, showcaseRootOf(root)]
  let plan: Promise<Map<string, PublicFile>> | null = null

  const currentPlan = () => {
    plan ??= readPlan(root)

    return plan
  }

  server.watcher.add(folders)
  server.watcher.on('all', (_event, path) => {
    if (!isInside(path, folders)) return

    plan = null
    server.ws.send({ type: 'full-reload' })
  })

  const respond = async (
    path: string,
    response: ServerResponse,
    next: (error?: unknown) => void,
  ) => {
    try {
      const read = (await currentPlan()).get(path)

      if (read === undefined) return next()

      await send(response, path, read)
    } catch (error) {
      // An invalid skill fails this request only, on Vite's error page: the next one reads the
      // folders again.
      plan = null
      next(error)
    }
  }

  server.middlewares.use((request, response, next) => {
    const path = publicPathOf(request.url ?? '/')

    // Every other request (pages, modules, Vite's own) passes straight on, without waiting.
    if (path === null) return next()

    respond(path, response, next).catch((error: unknown) =>
      server.config.logger.error(String(error)),
    )
  })
}

/**
 * Validates the skills, then publishes the showcase media and the crawler files with the
 * client build. Every published name carries a hash of its original, so Caddy caches it for
 * good; nothing is written to public/.
 */
export const skillsPlugin = (): Plugin => {
  const root = resolveSkillsRoot(process.env)

  return {
    name: 'nelcota-skills',
    configureServer: (server) => serveInDev(server, root),
    async generateBundle() {
      if (this.environment.name !== 'client') return

      const entries = [
        ...(await readPlan(root).catch((error: unknown) => this.error(String(error)))),
      ]

      for (let start = 0; start < entries.length; start += CONCURRENCY) {
        const batch = entries.slice(start, start + CONCURRENCY)
        const sources = await Promise.all(batch.map(([, read]) => read()))

        batch.forEach(([fileName], index) => {
          this.emitFile({ type: 'asset', fileName, source: sources[index] ?? '' })
        })
      }

      this.info(`${entries.length} showcase and crawler file(s) published`)
    },
  }
}
