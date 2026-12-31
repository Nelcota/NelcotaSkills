const registeredFiles = new Set([
  '.dockerignore',
  '.editorconfig',
  '.gitattributes',
  '.gitignore',
  'CLAUDE.md',
  'LICENSE',
  'README.md',
  'bun.lock',
  'bunfig.toml',
  'doctor.config.json',
  'knip.config.ts',
  'oxfmt.config.ts',
  'oxlint.config.ts',
  'package.json',
  'renovate.json',
  'tsconfig.client.json',
  'skills/tsconfig.json',
  'tsconfig.json',
  'vite.config.ts',
  'src/router.tsx',
  'src/routeTree.gen.ts',
  'tools/tsconfig.json',
])

const moduleFile = new RegExp(
  [
    String.raw`^src/modules/[^/]+/`,
    '(?:',
    String.raw`index\.ts`,
    String.raw`|[\w-]+\.(?:schema|service|operations|types|canvas)(?:\.test)?\.ts`,
    String.raw`|(?:components|hooks)/[\w-]+(?:\.test)?\.tsx?`,
    String.raw`|server/[\w-]+\.server(?:\.test)?\.ts`,
    ')$',
  ].join(''),
)

const areas = [
  ['src/contract', /^src\/contract\/[\w-]+(?:\.test)?\.ts$/, 'src/contract/<rule>.ts'],
  [
    'src/core',
    /^src\/core\/(?:index\.ts|[\w-]+\/[\w.-]+\.ts|__fixtures__\/.+)$/,
    'src/core/<area>/ or src/core/__fixtures__/',
  ],
  ['src/modules', moduleFile, 'src/modules/<module>/{components,hooks,server}/ or a role file'],
  [
    'src/server',
    /^src\/server\/(?:database\/migrations\/\d{4}-[\w-]+\.sql|[\w-]+\/[\w-]+(?:\.test)?\.ts)$/,
    'src/server/<responsibility>/ or a numbered migration',
  ],
  ['src/shared', /^src\/shared\/[^/]+\/.+$/, 'src/shared/<responsibility>/'],
  ['src/routes', /^src\/routes\/.+\.tsx?$/, 'a TanStack route'],
  ['src/styles', /^src\/styles\/[\w-]+\.css$/, 'src/styles/<sheet>.css'],
  ['kit', /^kit\/(?:[\w-]+\.ts|tsconfig\.json)$/, 'kit/<shared script>.ts or its tsconfig'],
  ['skills', /^skills\/(?:\.gitkeep|[^/]+\/.+)$/, 'skills/<name>/'],
  ['showcase', /^showcase\/[^/]+\/.+$/, 'showcase/<skill>/'],
  ['tools', /^tools\/[^/]+\/.+$/, 'tools/<purpose>/'],
  ['docs', /^docs\/(?:.+\.md|assets\/.+)$/, 'a Markdown document or docs/assets/'],
  [
    'infra',
    /^infra\/(?:Dockerfile|Caddyfile|compose\.yaml)$/,
    'infra/Dockerfile, infra/Caddyfile or infra/compose.yaml',
  ],
  ['patches', /^patches\/[^/]+\.patch$/, 'a dependency patch'],
  ['public', /^public\/.+$/, 'public/'],
  ['.github', /^\.github\/workflows\/[^/]+\.ya?ml$/, '.github/workflows/'],
  ['.zed', /^\.zed\/settings\.json$/, 'the project editor settings'],
  ['.claude', /^\.claude\/launch\.json$/, 'the preview server settings'],
] as const

const genericFolder = /(?:^|\/)(?:misc|utils|helpers|common|other|temp)\//i

const areaHint = (file: string) => {
  const area = areas.find(([prefix]) => file.startsWith(prefix + '/'))

  if (area === undefined) return 'a module, tool or registered project location'

  const [, allowed, hint] = area

  if (allowed.test(file)) return undefined

  return hint
}

const expectedLocation = (file: string) => {
  if (registeredFiles.has(file)) return undefined

  if (
    genericFolder.test(file) &&
    !file.startsWith('skills/') &&
    !file.startsWith('showcase/')
  ) {
    return 'a folder named for its feature or responsibility'
  }

  return areaHint(file)
}

export const inspectLocations = (files: readonly string[]) => {
  const issues: string[] = []

  for (const file of files) {
    const expected = expectedLocation(file)

    if (expected !== undefined) {
      issues.push('MISPLACED_FILE ' + file + ' — expected ' + expected)
    }
  }

  return issues
}
