import { defineConfig } from 'oxlint'

const ignorePatterns = [
  '**/node_modules/**',
  '**/dist/**',
  '**/.output/**',
  '**/.tanstack/**',
  '**/coverage/**',
  '**/test-results/**',
  'src/routeTree.gen.ts',
  'src/core/__fixtures__/**',
  // The nelcota-types sample projects: the broken one plants on purpose the casts and anys this config forbids.
  'skills/nelcota-types/examples/**',
]

// Code that reaches the browser never imports Node, Bun or skill reading.
const runtimeRestrictions = [
  'node:*',
  'bun',
  'bun:*',
  { group: ['#core'], allowTypeImports: true, message: 'Read skills in a server/ module.' },
  { group: ['#modules/*/**'], message: 'Import another module only through its index.ts.' },
]

const serverOnly = {
  group: ['#server/*'],
  message: 'Only an operations file or a route with an address for programs asks the server.',
}

// Only a server function file (*.operations.ts) imports a private server module: the Start
// compiler drops that import from the browser build, and its import protection fails the
// build if a private module still reaches the browser (importProtection in vite.config.ts).
const browserRestrictions = [
  ...runtimeRestrictions,
  { group: ['**/server/**', '**/*.server', '**/*.server.*'], importNamePattern: '.*' },
  serverOnly,
]

// The server knows nothing of screens. From shared it takes only the texts and how they are shown.
const serverRestrictions = [
  'react',
  'react-dom',
  'react/**',
  '@tanstack/react-router',
  '@tanstack/react-router/**',
  '#modules/*',
  '#shared/!(format|i18n)',
]

// The core is plain TypeScript: no React, router or Start. TanStack Markdown and Highlight are
// framework-free, so it may render with them.
const coreRestrictions = [
  'react',
  'react-dom',
  'react/**',
  '@tanstack/react-*',
  '@tanstack/react-*/**',
  '@tanstack/router-*',
  '@tanstack/router-*/**',
  '@tanstack/start-*',
  '@tanstack/start-*/**',
  '#modules/*',
  '#shared/*',
  '#server/*',
]

// The contract holds the rules the core and the browser share: pure TypeScript and zod only.
const contractRestrictions = [
  ...coreRestrictions,
  'node:*',
  'bun',
  'bun:*',
  '#core',
  '#contract',
]

export default defineConfig({
  plugins: ['typescript', 'react', 'jsx-a11y', 'unicorn', 'oxc', 'import', 'promise'],
  jsPlugins: ['./tools/quality/quality-plugin.ts', 'eslint-plugin-better-tailwindcss'],
  settings: {
    // Tailwind 4 reads the theme from the stylesheet, so the plugin knows our tokens.
    // Component classes from @layer components, such as markdown, count as known.
    'better-tailwindcss': { entryPoint: 'src/styles/global.css', detectComponentClasses: true },
  },
  ignorePatterns,
  options: {
    reportUnusedDisableDirectives: 'error',
    denyWarnings: true,
    typeAware: true,
    // TypeScript errors show up beside the lint, so a type-aware rule never reports on an
    // error type alone. typecheck.ts still checks every profile with tsrs and tsc.
    typeCheck: true,
  },
  // Correctness already turns on the basics (no-debugger, use-isnan, jsx-key, the jsx-a11y
  // ARIA checks...): list a rule below only when it is outside it or needs options.
  categories: {
    correctness: 'error',
  },
  rules: {
    // Tailwind classes: Tailwind's own canonical form, and no unknown, clashing, repeated or
    // deprecated class. Oxfmt already sorts and wraps them.
    'better-tailwindcss/enforce-canonical-classes': 'error',
    'better-tailwindcss/no-unknown-classes': 'error',
    'better-tailwindcss/no-conflicting-classes': 'error',
    'better-tailwindcss/no-duplicate-classes': 'error',
    'better-tailwindcss/no-deprecated-classes': 'error',
    'better-tailwindcss/no-unnecessary-whitespace': 'error',
    'better-tailwindcss/no-concatenated-classes': 'error',
    // One-line guards may skip braces (see CLAUDE.md); anything longer needs them.
    curly: ['error', 'multi-line'],
    'no-else-return': ['error', { allowElseIf: false }],
    'no-restricted-properties': [
      'error',
      { object: 'globalThis', property: 'isNaN' },
      { object: 'globalThis', property: 'isFinite' },
      { object: 'window', property: 'isNaN' },
      { object: 'window', property: 'isFinite' },
    ],
    'no-implicit-coercion': 'error',
    'no-self-compare': 'error',
    'no-unneeded-ternary': 'error',
    'typescript/no-deprecated': 'error',
    'typescript/prefer-nullish-coalescing': 'error',
    'no-redeclare': 'error',
    'no-useless-return': 'error',
    'no-nested-ternary': 'error',
    'no-lonely-if': 'error',
    'no-negated-condition': 'error',
    'no-shadow': 'error',
    'no-useless-concat': 'error',
    'no-useless-computed-key': 'error',
    'no-empty': 'error',
    'no-empty-function': 'error',
    // Functions are arrow constants (see CLAUDE.md).
    'func-style': ['error', 'expression'],
    'unicorn/explicit-length-check': 'error',
    'typescript/no-non-null-assertion': 'error',
    'typescript/no-explicit-any': 'error',
    'typescript/consistent-type-imports': 'error',
    'typescript/no-misused-promises': 'error',
    'typescript/no-unnecessary-type-assertion': 'error',
    'typescript/no-unnecessary-type-constraint': 'error',
    'typescript/no-unnecessary-template-expression': 'error',
    'typescript/no-unsafe-type-assertion': 'error',
    'typescript/no-unsafe-enum-comparison': 'error',
    'typescript/no-import-type-side-effects': 'error',
    'typescript/consistent-type-exports': 'error',
    'typescript/prefer-optional-chain': 'error',
    'typescript/prefer-readonly': 'error',
    'typescript/require-await': 'error',
    'typescript/return-await': 'error',
    // TanStack Router stops a loader by throwing notFound() or redirect(), which are not Errors.
    'typescript/only-throw-error': [
      'error',
      {
        allow: [
          {
            from: 'package',
            package: '@tanstack/router-core',
            name: ['NotFoundError', 'Redirect'],
          },
        ],
      },
    ],
    'typescript/switch-exhaustiveness-check': 'error',
    'typescript/no-unnecessary-condition': 'error',
    'typescript/no-unsafe-assignment': 'error',
    'typescript/no-unsafe-call': 'error',
    'typescript/no-unsafe-return': 'error',
    'typescript/no-unsafe-member-access': 'error',
    'typescript/no-unsafe-argument': 'error',
    'import/no-default-export': 'error',
    'react/rules-of-hooks': 'error',
    'react/no-array-index-key': 'error',
    'react/no-danger': 'error',
    'react/no-unstable-nested-components': 'error',
    'react/no-deriving-state-in-effects': 'error',
    'react/jsx-no-useless-fragment': 'error',
    'jsx-a11y/click-events-have-key-events': 'error',
    'jsx-a11y/label-has-associated-control': 'error',
    'jsx-a11y/no-static-element-interactions': 'error',
    'import/no-cycle': 'error',
    'import/no-duplicates': 'error',
    'import/newline-after-import': 'error',
    'promise/no-multiple-resolved': 'error',
    'quality/no-else': 'error',
    'quality/early-return': 'error',
    'quality/require-validator': 'error',
    'quality/no-ui-literals': 'error',
    'quality/spacing': 'error',
    'quality/no-empty-body': 'error',
    eqeqeq: ['error', 'always'],
    yoda: ['error', 'never'],
    'no-restricted-globals': ['error', 'isNaN', 'isFinite'],
    'typescript/no-floating-promises': ['error', { ignoreVoid: false }],
    'typescript/ban-ts-comment': [
      'error',
      { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true },
    ],
    'typescript/strict-boolean-expressions': [
      'error',
      {
        allowString: false,
        allowNumber: false,
        allowNullableObject: false,
        allowNullableBoolean: false,
        allowNullableString: false,
        allowNullableNumber: false,
        allowAny: false,
      },
    ],
    complexity: ['error', 8],
    'max-depth': ['error', 3],
    'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }],
    'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true }],
    'max-params': ['error', 4],
    'max-nested-callbacks': ['error', 3],
    'react/jsx-max-depth': ['error', { max: 5 }],
  },
  overrides: [
    {
      files: ['src/**/*.{ts,tsx}'],
      excludeFiles: [
        'src/core/**',
        'src/server/**',
        'src/**/server/**',
        '**/*.server.ts',
        '**/*.test.ts',
        '**/*.test.tsx',
      ],
      rules: {
        'no-restricted-imports': ['error', { patterns: browserRestrictions }],
        'no-restricted-globals': ['error', 'isNaN', 'isFinite', 'Bun', 'process'],
      },
    },
    {
      files: ['src/**/*.operations.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: runtimeRestrictions }],
      },
    },
    {
      // These routes are addresses for programs: their handlers never reach the browser.
      files: ['src/routes/{api,correio,foto}.*.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: runtimeRestrictions }],
      },
    },
    {
      files: ['src/server/**/*.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: serverRestrictions }],
      },
    },
    {
      files: ['src/core/**/*.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: coreRestrictions }],
      },
    },
    {
      files: ['src/contract/**/*.ts'],
      excludeFiles: ['**/*.test.ts'],
      rules: {
        'no-restricted-imports': ['error', { patterns: contractRestrictions }],
      },
    },
    {
      files: ['src/shared/**/*.{ts,tsx}'],
      excludeFiles: ['**/*.test.ts', '**/*.test.tsx', '**/*.operations.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          { patterns: [...browserRestrictions, '#modules/*'] },
        ],
      },
    },
    {
      // These tools load a default export by convention.
      files: ['*.config.ts', 'tools/quality/quality-plugin.ts'],
      rules: {
        'import/no-default-export': 'off',
      },
    },
  ],
})
