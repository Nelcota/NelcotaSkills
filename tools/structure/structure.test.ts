import { expect, test } from 'bun:test'
import { mkdir, mkdtempDisposable, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { $ } from 'bun'

import { checkStructure } from './check-structure'
import { inspectLocations } from './locations'

test('entry points, modules, core areas and content keep their conventions', () => {
  expect(
    inspectLocations([
      'package.json',
      'vite.config.ts',
      'src/router.tsx',
      'src/routeTree.gen.ts',
      'src/routes/skills.$name.tsx',
      'src/styles/tokens.css',
      'src/shared/i18n/pt-BR.json',
      'src/core/index.ts',
      'src/core/runtime/frontmatter.ts',
      'src/contract/skill-name.ts',
      'kit/cdp.ts',
      'skills/tsconfig.json',
      'src/core/__fixtures__/valid/SKILL.md',
      'src/modules/catalog/index.ts',
      'src/modules/catalog/catalog.service.ts',
      'src/modules/catalog/catalog.service.test.ts',
      'src/modules/catalog/catalog.operations.ts',
      'src/modules/catalog/components/skill-card.tsx',
      'src/modules/catalog/components/skill-card.test.tsx',
      'src/modules/catalog/hooks/use-search.ts',
      'src/modules/catalog/server/catalog.server.ts',
      'skills/writer/SKILL.md',
      'showcase/writer/email/antes.md',
      'tools/build/skills-plugin.ts',
      'infra/Dockerfile',
      'infra/Caddyfile',
      'public/favicon.svg',
      'patches/example.patch',
      '.github/workflows/ci.yml',
    ]),
  ).toEqual([])
})

test('misplaced files fail regardless of extension or import usage', () => {
  const invalid = [
    'loose.ts',
    'notes.txt',
    'src/loose.tsx',
    'src/shared/loose.css',
    'src/core/loose.ts',
    'src/modules/loose.ts',
    'src/modules/catalog/loose.ts',
    'src/modules/catalog/catalog.server.ts',
    'src/modules/catalog/server/catalog.ts',
    'src/modules/catalog/components/nested/card.tsx',
    'src/modules/catalog/utils/format.ts',
    'src/styles/nested/sheet.css',
    'tools/loose.ts',
    'tools/misc/loose.ts',
    'infra/loose.yaml',
    'src/server/loose.ts',
    'src/server/database/migrations/loose.sql',
    'docs/loose.ts',
    'patches/loose.ts',
    '.github/loose.yml',
  ]

  const issues = inspectLocations(invalid)

  expect(issues).toHaveLength(invalid.length)

  for (const file of invalid) {
    expect(issues.some((issue) => issue.startsWith('MISPLACED_FILE ' + file + ' '))).toBe(true)
  }
})

test('the working tree includes new files, respects ignores and recovers after a move', async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), 'structure-'))

  const cwd = directory.path
  const module = join(cwd, 'src/modules/catalog')
  const misplaced = join(module, 'loose.ts')

  await $`git init --quiet`.cwd(cwd)
  await mkdir(join(module, 'components'), { recursive: true })
  await writeFile(join(cwd, 'package.json'), '{}')
  await writeFile(join(cwd, '.gitignore'), '.env*\n')
  await writeFile(join(cwd, '.env.local'), '')
  await writeFile(misplaced, 'export const loose = 1')

  expect((await checkStructure(cwd)).issues).toEqual([
    'MISPLACED_FILE src/modules/catalog/loose.ts — expected src/modules/<module>/{components,hooks,server}/ or a role file',
  ])

  await $`git add -- src/modules/catalog/loose.ts`.cwd(cwd)
  await rename(misplaced, join(module, 'components', 'loose.tsx'))

  expect(await checkStructure(cwd)).toEqual({ files: 3, issues: [] })
})
