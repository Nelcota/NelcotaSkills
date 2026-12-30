import type { KnipConfig } from 'knip'

// Framework files are entries of our own, so an unexpected export beside the one each
// convention loads is still reported. Mark the loaded export with a @public JSDoc tag.
const config = {
  // The skill tools run in every build, so their imports count as production code.
  entry: [
    'src/router.tsx!',
    'tools/skills/validate-skills.ts!',
    'tools/skills/sync-kit.ts',
    'tools/skills/smoke-node.ts',
    'tools/build/postbuild.ts!',
    // Loaded by vite.config.ts, which Knip reads only outside production mode.
    'tools/build/skills-plugin.ts!',
    'tools/{quality,structure}/*.ts',
    'tools/server/{local,connect}.ts',
    'tools/server-tests/*.test.ts',
    'src/**/*.test.{ts,tsx}',
    // The nelcota-types command, and the helpers the skill tests share.
    'skills/nelcota-types/scripts/types.ts',
    'tools/skill-tests/**/*.ts',
  ],
  project: [
    'src/**/*.{ts,tsx,css}!',
    'tools/skills/*.ts!',
    'tools/build/*.ts!',
    'tools/{quality,structure,server,server-tests}/*.ts',
    '*.ts',
  ],
  // Production mode skips the TypeScript plugin, so the subpath imports are repeated.
  paths: {
    '#contract': ['./src/contract/index.ts'],
    '#core': ['./src/core/index.ts'],
    '#modules/*': ['./src/modules/*/index.ts'],
    '#server/*': ['./src/server/*/index.ts'],
    '#shared/*': ['./src/shared/*/index.ts'],
  },
  includeEntryExports: true,
  ignoreIssues: {
    // The router generator owns this file and exports every route for the build.
    'src/routeTree.gen.ts': ['exports', 'types'],
  },
  ignoreDependencies: [
    // Declarations required by skipLibCheck: false.
    '@types/babel__core',
    // TypeScript 6: the nelcota-types tests load it by path to cover the classic API, and Intent
    // needs its compiler API to check the code blocks of the skills.
    '@typescript/typescript6',
  ],
} satisfies KnipConfig

export default config
