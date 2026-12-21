import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { isSkillName } from '#contract'

import { failMany, ok, type Result, type SkillIssue } from '../domain/result.ts'
import { showcaseFrontmatterSchema } from '../domain/skill.schema.ts'
import type { ImageExtension, Showcase, ShowcaseSide } from '../domain/skill.types'
import { validateFrontmatter } from '../domain/validate-frontmatter.ts'
import type { Place } from './place'
import { hashFile, readMediaFileSize } from './read-media.ts'
import { readRegularTextFile } from './read-regular-file.ts'

const SIDES = { before: 'antes', after: 'depois' } as const
const IMAGE_EXTENSIONS = new Map<string, ImageExtension>([
  ['png', 'png'],
  ['jpg', 'jpg'],
  ['jpeg', 'jpg'],
  ['webp', 'webp'],
  ['webm', 'webm'],
])

type Example = {
  directory: string
  label: string
  files: string[]
}

const readSide = async (example: Example, base: string): Promise<Result<ShowcaseSide>> => {
  const matches = example.files.filter((file) => file.replace(/\.[^.]+$/, '') === base)
  const where = `${example.label}/${base}`

  if (matches.length !== 1) {
    return failMany([
      { path: where, message: `needs exactly one ${base}.md, .png, .jpg, .webp or .webm` },
    ])
  }

  const file = matches[0] ?? ''
  const extension = file.slice(base.length + 1).toLowerCase()
  const source = join(example.directory, file)

  if (extension === 'md') {
    return ok({ kind: 'markdown', file, text: (await readFile(source, 'utf8')).trim() })
  }

  const image = IMAGE_EXTENSIONS.get(extension)

  if (image === undefined) {
    return failMany([{ path: `${example.label}/${file}`, message: 'unsupported file type' }])
  }

  const [size, hash] = await Promise.all([readMediaFileSize(source, image), hashFile(source)])

  return ok({ kind: 'image', file, source, extension: image, size, hash })
}

/** Text, picture or recording: the page lays out both sides of an example the same way. */
const mediaOf = (side: ShowcaseSide) => {
  if (side.kind === 'markdown') return 'markdown'

  if (side.extension === 'webm') return 'video'

  return 'image'
}

const readExample = async (example: Example, slug: string): Promise<Result<Showcase>> => {
  if (!isSkillName(slug)) {
    return failMany([
      {
        path: example.label,
        message: 'folder name must use lowercase letters, digits and hyphens',
      },
    ])
  }

  const path = `${example.label}/showcase.md`
  const text = await readRegularTextFile(join(example.directory, 'showcase.md'))

  if (text === null) return failMany([{ path, message: 'showcase.md is missing' }])

  const header = validateFrontmatter(path, text, showcaseFrontmatterSchema)
  const [before, after] = await Promise.all([
    readSide(example, SIDES.before),
    readSide(example, SIDES.after),
  ])
  const issues: SkillIssue[] = [header, before, after].flatMap((part) =>
    part.ok ? [] : part.issues,
  )

  if (!header.ok || !before.ok || !after.ok) return failMany(issues)

  if (mediaOf(before.value) !== mediaOf(after.value)) {
    return failMany([
      {
        path: example.label,
        message: 'antes and depois must be the same kind: both text, pictures or recordings',
      },
    ])
  }

  return ok({ slug, ...header.value.data, before: before.value, after: after.value })
}

/** Reads every showcase/<skill>/<example>/ folder. A skill without the folder has no showcases. */
export const readShowcases = async (showcase: Place): Promise<Result<Showcase[]>> => {
  const entries = await readdir(showcase.directory, { withFileTypes: true }).catch(() => [])
  const folders = entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
  const sorted = folders.sort((left, right) => left.name.localeCompare(right.name, 'en'))

  const results = await Promise.all(
    sorted.map(async (folder) => {
      const directory = join(showcase.directory, folder.name)
      const folderEntries = await readdir(directory, { withFileTypes: true })
      const files = folderEntries.filter((entry) => entry.isFile()).map((entry) => entry.name)
      const example = { directory, label: `${showcase.label}/${folder.name}`, files }

      return readExample(example, folder.name)
    }),
  )

  const issues = results.flatMap((result) => (result.ok ? [] : result.issues))

  if (issues.length > 0) return failMany(issues)

  return ok(results.flatMap((result) => (result.ok ? [result.value] : [])))
}
