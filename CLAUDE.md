# NelcotaSkills

Site that sells the skills in this repository as a subscription: an open part (home, a page for each skill with a real **before and after**, two free skills, help, legal pages), the purchase (account, payment, connecting the computer) and the customer's area. The screens ask one place for everything (`src/shared/backend`), and the server behind it lives in `src/server`, with PostgreSQL. **It runs only on a developer's computer for now**: charging, e-mail and Google are stand-ins there, and the production image still serves files alone.

Every page is generated **statically** (prerendered at build time). Who is signed in and what they have is asked by the browser, in server functions.

---

## Stack

- **TanStack Start** (React) with **TanStack Router**, file-based routing and static prerendering
- **React 19.3+** (its `<ViewTransition>` is not used: see Animations)
- **Vite 8** (Rolldown + Oxc) as the build tool
- **Tailwind CSS** (latest version), with the design system tokens in `@theme`
- **TypeScript 7** (native compiler) in strict mode, and **TypeScript only** (see below)
- **Bun** as runtime and package manager
- **Oxc toolchain** for everything it covers:
  - **Oxlint** for linting, with type-aware rules and React plugins (`oxlint.config.ts`), and **better-tailwindcss** through `jsPlugins` for Tailwind classes: Tailwind's own canonical form, unknown, conflicting, duplicate or deprecated classes, fixed by `lint:fix`
  - **Oxfmt** for formatting, import sorting and Tailwind class sorting (`oxfmt.config.ts`)
- **Bun Test** + Testing Library (happy-dom DOM) for tests
- Quality tooling inherited from NelcotaEnterprise in `tools/`: our own Oxlint plugin (`tools/quality`), structure checker + Knip (`tools/structure`), React Doctor and typecheck with **tsrs** and **tsc** across the five TypeScript profiles (site, browser, skills, kit, tools)
- **Solar Icons** (`@solar-icons/react`, linear style, one import per icon) only through the `Icon` component in `src/shared/ui`
- **PostgreSQL** for the data, **Drizzle** (`drizzle-orm` with the `postgres` driver) for typed queries and **Better Auth** for passwords, sessions, codes and the second step. No `drizzle-kit`: it brings esbuild, and the migrations are plain SQL files
- **Caddy** serving the build in production

Always use `bun` / `bunx`. Never use npm, pnpm or yarn, and never create a lockfile other than `bun.lock`.

Do not add ESLint, Prettier, Biome, Babel, esbuild, Next.js, Redux, styled-components or ready-made UI libraries. An ESLint-format plugin loaded through Oxlint's `jsPlugins` (like `better-tailwindcss`) is allowed: it runs inside Oxlint, without ESLint. If something in the stack does not cover a case, ask before bringing in another tool.

---

## Versions: always the latest

This project uses **the latest version of everything**, not LTS.

- When installing or updating, always use the latest published stable version (`bun add <package>@latest`). Never pick an older version "to be safe".
- Before adding a dependency or writing config, **check its current version and current documentation**. Do not rely on memory: APIs and option names change.
- Node: the latest **Current** version (not LTS), on the machine and in CI too.
- Docker images: `caddy:alpine` and, for the build, `oven/bun` at the same version as `engines.bun` in `package.json` (Renovate bumps both together).
- Type patches for dependencies live in `patches/` (needed with `skipLibCheck: false`). When updating, check whether they still apply.
- `bun.lock` is versioned, so the build is reproducible across updates.
- To update everything: `bun update --latest`, then `bun run check` and `bun run build`.
- If a new version breaks something, fix the code for the new version. Only downgrade if it is impossible, and explain why.
- Never use `@ts-ignore`, legacy flags or APIs marked as deprecated to work around an update.

---

## TypeScript only

- **No `.js`, `.jsx`, `.mjs` or `.cjs` files** in the repository. Code is `.ts` or `.tsx`.
- Configs in TS: `vite.config.ts`, `oxlint.config.ts`, `oxfmt.config.ts`, `knip.config.ts`. The Oxlint plugin is TS too (`tools/quality/quality-plugin.ts`).
- JSON only where the tool requires it: `package.json`, `tsconfig*.json`, `doctor.config.json`, `renovate.json`, the test times Bun writes (`tools/testing/test-timings.json`) and the text catalog `src/shared/i18n/pt-BR.json`.
- `tsconfig` with `allowJs: false`.
- Scripts run directly with `bun`, with no compile step.

---

## Structure

Single project (no monorepo). There is only one app, so `apps/` and `packages/` would be weight with no benefit.

```
skills/                       ← content only; each folder is installed whole
  tsconfig.json               ← the skills' TypeScript profile (Node types only); not installed
  <skill-name>/
    SKILL.md
    references/ …
    scripts/kit/              ← optional: copies of kit/, written by `bun run sync:kit`

kit/                          ← scripts shared by several skills (CDP client, browser launcher, aiming, dialogs, Result), the single source

showcase/                     ← optional, read only by the site, never installed
  <skill-name>/
    pagina.md                 ← optional: page headline, summary and catalog category
    <example>/
      showcase.md             ← frontmatter: title, prompt
      antes.md | antes.png      (before)
      depois.md | depois.png    (after)

src/
  contract/                   ← rules every side shares: skill name, page data, paths, the contract with the server, prices, days
  core/                       ← read, validate and render skills; no UI
    domain/                   ← Skill and Showcase types, frontmatter schemas, Result
    source/                   ← reads skills/ and showcase/ from disk
    catalog/                  ← loadCatalog(): read once per build, find(name)
    render/                   ← Markdown → sanitized HTML
    publish/                  ← which files a showcase picture is published as
    runtime/                  ← Bun's YAML and HTMLRewriter, read off the runtime
    __fixtures__/             ← test skills and showcases (never in skills/)
    index.ts
  server/                     ← the server, one folder per responsibility, each with its index.ts
    config/ database/ clock/ limits/ http/ visits/   ← environment, tables and migrations, the day, tries, answers
    auth/ account/ session/   ← sessions and passwords, what the person does with the account, what the screens get
    payment/ billing/         ← who charges (a stand-in), plans, receipts and the work of each day
    mail/ devices/ library/ help/ skills/
    addresses/                ← answers to programs: the computer that connects, photos, the local inbox
  modules/                    ← site features
    home/                     ← home page: the 12 skills, results, price, questions
    skill/                    ← the skills' data for every page, and the page of a skill
    free/                     ← the two free skills
    account/                  ← sign up, sign in, links of the e-mails
    checkout/                 ← plan, payment, coupon
    connect/                  ← connecting a computer
    library/                  ← "Minhas skills"
    billing/                  ← subscription, receipts, contract
    settings/ your-data/      ← profile, appearance, protection; what is kept of the person
    help/ legal/              ← help form, terms, privacy, refund
    inbox/                    ← the inbox of a developer's computer, and the demo's
  shared/
    ui/                       ← base components (icon, logo, headings, tabs)
    layout/                   ← the frames of a page: site, customer's area, centered block
    backend/                  ← who answers the screens: the server's calls, and the demo of the tests
    calendar/ motion/ qr/ theme/   ← the desk calendar, scroll effects, QR codes, light and dark
    form/                     ← field checks, masks, failure notice
    router/                   ← error pages, URL rewrites, route focus, section links
    illustration/             ← a small drawing of what each skill does, in lines and one blue part
    html/                     ← TrustedHtml and its Trusted Types policy
    seo/                      ← page head, sitemap, robots.txt and llms.txt
    format/                   ← sizes and other display formatting
    i18n/                     ← pt-BR.json + t()
  routes/                     ← TanStack Router routes, thin
    __root.tsx
    index.tsx
    skills.$name.tsx
  styles/
    tokens.css                ← design system (@theme)
    global.css
  router.tsx

tools/
  build/                      ← Vite skills plugin, image encoding, postbuild (CSP + precompression)
  skills/                     ← validate-skills, sync-kit and the Node smoke test
  skill-tests/                ← tests of the skills' scripts and of kit/, outside the installed folders
  quality/                    ← Oxlint plugin, rule tests, typecheck
  structure/                  ← where each file may live
  server/                     ← `bun run dev`: database, migrations, site; and the example of the connect command
  server-tests/               ← the server's rules, tried against a real PostgreSQL
  testing/                    ← test DOM, test times and the preview server

public/
infra/
  Dockerfile
  Caddyfile
  compose.yaml               ← the database of `bun run dev`

vite.config.ts                ← prerender
knip.config.ts
oxlint.config.ts
oxfmt.config.ts
tsconfig.json
package.json
bun.lock
```

### Responsibilities

- `skills/` is content only. Adding a skill must never require changing code.
- `src/contract` holds the few rules both sides need (the skill name pattern and the server function parameters, media sizes, published paths, the install command). It imports only `zod`.
- `src/core` **knows nothing about React, TanStack Router/Start or UI**. It is pure TypeScript, testable in isolation, used by the site and by `tools/`. The `domain` area has no `node:*`; reading the disk lives in `source`, and server code gets skills only through `loadCatalog(process.env)`.
- `src/modules` is organized **by feature**, not by file type.
- `src/routes` has no logic. A route declares the `loader`, calls the module and renders the module's components.

### Data

- File reading happens **only on the server/at build time**. The server function (`createServerFn` with `.validator(schema)`) lives in `<module>.operations.ts` and imports `server/<module>.server.ts` directly, which calls `core`: the Start compiler replaces the `handler` with a call in the browser and removes that import from the client bundle.
- `SKILLS_DIR=src/core/__fixtures__/valid/skills bun run build` builds the site with the test skills, useful while `skills/` is empty. The examples are always read from the `showcase/` folder beside the skills folder.
- Since the site is static, prefer TanStack Start's **static server functions**, so data is resolved at build time.
- A server function that takes a skill name validates it with `skillParamsSchema` from `#contract`. Zod runs `jitless` (set there), since the CSP allows no eval.
- Routes load data through the `loader` and read it with `Route.useLoaderData()`. No `useEffect` to fetch data.
- Every route is prerendered, including `/skills/<name>` for every skill found.

### Back end

- Screens talk only to `backend`, `useSession` and `useSessionProblem`. The contract is `src/contract/backend-types.ts`: every call answers an `Outcome`, never throws for an expected failure.
- `backend.ts` picks who answers. The site uses `serverBackend`; the tests and the mockup use `demoBackend`, which keeps its data in the browser (`VITE_BACKEND=demo`, set by `tools/testing/dom.ts`).
- A call goes `server-backend.ts` → `*.operations.ts` (a `createServerFn` with its schema from `backend.schema.ts`) → `asVisitor` or `asPerson` (`src/server/visits`) → a function of `src/server`. `asPerson` answers `signed-out` for who is not signed in. An unexpected error is logged without what the person sent (`describeError`) and the screen hears `unavailable`.
- What both sides check lives in `src/contract`, such as the CPF and the CNPJ, which has letters since July 2026: the screen helps, the schema of the server decides.
- **The browser never says a price, an owner or a date.** The server works them out, and every query of somebody's data filters by `user_id`.
- What must happen once runs inside `withTurn` (one thing at a time for each person). A Pix that waits is ended or settled (`closeOpenPix`) before anything else is paid for. A receipt never changes: a trigger in the database refuses it.
- Every way in goes through `openAccount`, which asks for the second step. A try is counted (`takeTurn`) **before** it is looked at, so many at the same moment get no more.
- Whoever typed an address may not own it: a new account gets its password with the code or the link, never at sign up, and a message a stranger wrote is not repeated to the address they typed.
- Only hashes of tokens are kept. The number of a card is never kept, and CPF only masked.
- Days (charges, refunds, receipts) come from `readToday()`; links and codes expire by the real clock. `runWaitingDays()` does the work of each day once, when somebody opens the site, and `cleanUp` forgets the tries, links and codes that are over.
- The database changes only by a new numbered file in `src/server/database/migrations/`. One that ran is never edited. `tools/server/migrate.ts` runs them, and the tables in `schema.ts` follow them.
- **Stand-ins of a local site** (`IS_LOCAL`, refused for any address but localhost): `local-gateway.ts` charges, messages go to `/caixa-de-entrada`, Google signs in an example person, and that page also moves the calendar. Each real one comes in at one place: `openGateway`, `sendMail` and `signInWithGoogle`.
- To see each case: the card `4000 0000 0000 0002` is refused at once and `4000 0000 0000 0341` only when the plan renews; a Pix pays itself after six seconds, or is refused for a name with "recusado"; the coupons are `NELCOTA10`, `ANUAL10`, `VENCIDO` and `SEMREDE`.
- The computer that connects uses `/api/conectar/pedir`, `/api/conectar/esperar` and `/api/skills`; `bun run local:connect` is an example of it. The server gives the paid skills only while the plan works.

### Dependency direction

```
routes → modules → core ──────┐
           ↓                  ↓
         shared ─────→   contract
           ↓ (operations)     ↑
         server ──────────────┘
```

- `contract` imports nothing but `zod`.
- `core` imports nothing from `modules`, `shared`, `routes`, `react` or from TanStack's React, Router or Start (`@tanstack/react-*`, `router-*`, `start-*`). TanStack Markdown and Highlight are framework-free and may be used.
- `shared` does not import from `modules`.
- `server` imports from `contract`, `core` and, of `shared`, only `format` and `i18n`. Nothing imports it but `*.operations.ts` and the routes that answer programs (`api.*`, `foto.*`, `correio.*`).
- A module only imports another through its `index.ts`.
- `.server.ts` code is never imported by a component directly, only through a server function.
- Browser code does not import `node:*`, `bun` or values from `#core` (types only).
- Markdown becomes HTML at build time with **TanStack Markdown** (`src/core/render/markdown.ts`), and code blocks are colored with **TanStack Highlight** (`src/core/render/highlight.ts`): `th-*` classes, colored with the tokens in `global.css`. A `diff` fence names each file on a line of its own and colors the code in that file's language (`src/core/render/diff-language.ts`). Frontmatter uses `Bun.YAML`, read from the runtime in `src/core/runtime/bun-parsers.ts`: importing from `'bun'` inside `src/` brings types that clash with Vite's.

These rules are enforced in `oxlint.config.ts` with `no-restricted-imports` (only `.operations.ts` imports a module from `server/`) and, at build time, by Start's import protection (`importProtection` in `vite.config.ts`), which fails if a `*.server.*` or `server/` file reaches the browser. `bun run check:structure` checks where each file may live.

### Imports

Use native **subpath imports** (the `imports` field in `package.json`), never long relative paths (`../../..`):

```json
"imports": {
  "#contract": "./src/contract/index.ts",
  "#core": "./src/core/index.ts",
  "#kit/*": "./kit/*",
  "#modules/*": "./src/modules/*/index.ts",
  "#server/*": "./src/server/*/index.ts",
  "#shared/*": "./src/shared/*/index.ts",
  "#skills/*": "./skills/*"
}
```

`#kit/*` and `#skills/*` are for the tests in `tools/skill-tests/`; a skill's own scripts import each other relatively, since they run from the installed folder.

```ts
import { skillPath } from '#contract'
import { loadCatalog } from '#core'
import { ShowcaseSection } from '#modules/showcase'
import { t } from '#shared/i18n'
```

Relative imports only within the module itself.

---

## Naming

| What | Pattern | Example |
|---|---|---|
| Folders | kebab-case, singular noun | `showcase/`, `skill/` |
| `.ts` files | kebab-case + role suffix | `showcase.service.ts` |
| Components | kebab-case `.tsx` file, PascalCase component | `compare-slider.tsx` → `CompareSlider` |
| Hooks | file and name with `use` | `use-reduced-motion.ts` → `useReducedMotion` |
| Routes | TanStack Router convention | `skills.$name.tsx` |
| Tests | next to the file, `.test.ts(x)` | `showcase.service.test.ts` |
| Functions | camelCase, verb first | `findShowcase`, `parseSkill` |
| Types | PascalCase, no `I` prefix | `Skill`, `Showcase` |
| Props | `<Component>Props` | `CompareSliderProps` |
| Global constants | SCREAMING_SNAKE_CASE | `MAX_EXAMPLES` |
| Booleans | `is`, `has`, `should` | `hasShowcase` |

Role suffixes: `.service.ts` (pure logic), `.operations.ts` (server functions), `server/*.server.ts` (private build code), `.canvas.ts` (a drawing engine on a canvas), `.schema.ts` (validation), `.types.ts` (types), `.test.ts` (test).

---

## Modules

Every module has the same anatomy:

```
modules/<module>/
  components/
    <component>.tsx
    <component>.test.tsx
  hooks/
  <module>.schema.ts
  <module>.service.ts
  <module>.service.test.ts
  <module>.operations.ts     ← createServerFn
  server/
    <module>.server.ts      ← reads files, calls core
  <module>.types.ts
  index.ts                  ← the module's public API
```

- `index.ts` exports only what others need. The rest is internal.
- Logic goes in `*.service.ts`, as pure functions. Components only present.
- Before creating a new module, check whether the feature fits an existing one.

---

## Code style

### Required

- **Never use `else`.** Use guard clauses and early return.
- **Explicit null checks** before using any optional value.
- **Early return** for every invalid or empty case, at the top of the function or component.
- **Blank line** separating guards, logic and return.
- Service functions **do not throw on expected cases**: they return `null` or a `Result`. `throw` only for truly unexpected errors.
- **Code in English** (names, comments, tests, logs). **User-facing text in pt-BR**, always from the catalog `src/shared/i18n/pt-BR.json` via `t()`. The `quality/no-ui-literals` rule blocks loose text in JSX.
- `curly` in `multi-line` mode: a one-line guard may go without braces; everything else gets braces.
- Lint limits: 300 lines per file, 50 per function, complexity 8, nesting 3, 4 parameters, JSX depth 5.
- **Named exports** always. `default export` only where the tool requires it (configs).
- Small functions with names that say what they do, always as `const fn = () => {}` (the `func-style` rule).
- No type-narrowing assertions (`value as Foo`): narrow with a type guard (`value is Foo`).
- No `any`. Use `unknown` and narrow the type.
- No nested ternaries.
- `import type` for type-only imports.

### Example

```ts
export const findShowcase = (skill: Skill): Showcase | null => {

  const entry = skill.showcase?.[0]

  if (!entry) return null

  if (!entry.before || !entry.after) return null


  const kind = detectKind(entry.before)

  if (kind === 'unknown') return null


  return {
    prompt: entry.prompt,
    before: entry.before,
    after: entry.after,
    kind,
  }
}
```

### Wrong

```ts
// ❌ else, nesting, no null check
export const findShowcase = (skill: Skill) => {
  if (skill.showcase) {
    const entry = skill.showcase[0]
    if (entry.before && entry.after) {
      return { ...entry }
    } else {
      return null
    }
  } else {
    return null
  }
}
```

### React

- Function components only, typed with `type <Component>Props`.
- Early return in components too: with no data, return `null` or the empty state at the top.
- No `useEffect` to derive state or fetch data. Derive during render; fetch in the `loader`.
- A `<Navigate>` always goes inside `<GoOnce>` (`#shared/router`): alone, a page that reads the address redirects without end.
- Reusable interaction logic becomes a hook in `hooks/`.
- Accessibility is not optional: semantic HTML, `aria-*` where needed, everything keyboard-operable.
- When a button leaves the page with its item, `focusNeighbor` (`#shared/form`) takes the focus to the next one.
- The router marks every link to the open page as the current one, and `activeProps` cannot undo it: a shortcut to a page the menu lists is a `DoorLink` (`src/shared/layout`).

```tsx
type SkillCardProps = {
  skill: Skill | null
}

export const SkillCard = ({ skill }: SkillCardProps) => {

  if (!skill) return null


  const hasShowcase = skill.showcase.length > 0


  return (
    <article className="rounded-2xl border border-border bg-card p-6">
      <h2 className="text-subtitle text-text">{skill.name}</h2>
      <p className="text-body text-text-muted">{skill.description}</p>

      {hasShowcase && <ShowcaseBadge />}
    </article>
  )
}
```

### TypeScript

`tsconfig.json` with, at minimum:

- `strict: true`
- `noUncheckedIndexedAccess: true`
- `exactOptionalPropertyTypes: true`
- `noImplicitOverride: true`
- `verbatimModuleSyntax: true`
- `allowJs: false`

### Oxlint

Keep on, at minimum:

- `no-else-return`, `curly`, `eqeqeq`, `no-nested-ternary`
- `typescript/no-explicit-any`, `typescript/consistent-type-imports`
- the `react`, `react-hooks` and `jsx-a11y` plugins
- `no-restricted-imports` enforcing the dependency direction
- the type-aware rules and `options.typeCheck`, which shows TypeScript errors alongside lint

The `correctness` category already turns on the basic rules: list in the config only rules outside it or that need options.

Do not disable a rule with a comment without explaining why on the same line.

The `quality` plugin rules have unit tests with Oxlint's `RuleTester` (`tools/quality/quality-rules.test.ts`); `test:rules` checks the same samples through the whole config.

---

## Design

**Dark, with a light tone only in the pages of who signed in** (`data-tone`, applied before the first paint by `first-paint.tsx`). Tokens live in `src/styles/tokens.css`, in Tailwind's `@theme`, each with a comment that says what it is for. Use only them: no loose color, size, font or opacity in code. Utilities that mix tokens (`page`, `panel`, `split`, `split-wide`, `button…`, `text-link`, `to-define`) live in `global.css`.

- **Two moods.** The open pages, signing in and paying are bold: slanted blades of light, titles with a living object among the words, effects as the page scrolls. The customer's area is an app everybody knows how to use: rail, menu and one page, sober, easy to read.
- **The page always moves with the scroll.** Nothing is pinned, and no light follows the cursor. An effect explains something or answers the person.
- **Text at 200% and long names never widen the page.** A `.grid` has one column as wide as its box (`global.css`), rows wrap, and a fixed height is a `min-h`.
- **One grid.** The `page` column (68rem) on the open pages; three columns in the customer's area, with every block closing on the same line. Few blocks: the main one is framed (`tile`, `tile-warm`), the rest sits on the page. No shadow around a panel on the dark, no black box inside a gray block.
- **Color.** Graphite and white, and orange (`accent`) with one meaning: look here now, what is chosen, what is new. Green for what is paid, red only for what removes or ends. The logo and the main button (white) are never orange.
- **No control that looks like the browser's**: calendar, choices and switches are ours, and work by keyboard.
- **Every page of the customer's area has a way back**, and opening something never moves its neighbors.
- **Buttons.** Three levels: `button-light` for the main action, `button-outline` for the others, plain text for light ones. 52px tall, 44px for `button-small`. No underlined link acting as a button.
- **Text.** Geist (Light for titles, never above 500 in new ones), and Geist Mono for code. Nothing below 15px. AA contrast for all text.
- **Errors.** Beside the field: the problem, then the way out, with what was typed kept. A failure that is not the person's is said without blame ("Não deu para entrar agora", "Já estamos resolvendo"). Error pages show the code, the logo and the name.
- **The logo is never altered**: one color, the original drawing, never faded or in pieces while the person waits.
- **Comparing.** Pulling to the right always reveals *Depois*.
- What the company still has to decide is written "definir: …" with `to-define`.

---

## Skills and showcase

- Every `SKILL.md` needs frontmatter with `name` and `description`. The build **fails with a clear message** if either is missing.
- `validate:skills` also runs **TanStack Intent**'s `intent maintainer validate`: `SKILL.md` up to 500 lines, relative links that exist and `references/` files linked directly from `SKILL.md`.
- The skill's `name` defines the URL: `/skills/<name>`.
- Every skill carries the MIT license itself, since the install copies only its folder: a copy of the root `LICENSE` in `skills/<name>/LICENSE` and `license: MIT` in the `SKILL.md` frontmatter.
- Every skill also carries `agents/openai.yaml`, the metadata Codex reads beside `SKILL.md`: `interface.display_name`, a `short_description` of at most 64 characters, `brand_color` (`#7CF5C8`) and a `default_prompt` that calls the skill as `$<name>`. It is optional for the build, but `validate:skills` checks it when present (`src/core/source/read-codex-metadata.ts`). Write the skill's text for any agent: name `AGENTS.md` beside `CLAUDE.md`, and `.agents/skills/` beside `.claude/skills/`.
- Skills install with the skills CLI: `npx skills add Nelcota/NelcotaSkills --skill <name>` (`installCommand` in `src/contract`). It clones the public repository and copies `skills/<name>/` whole, so the folder holds only what the user should get. There is no `.zip`.
- Examples live in `showcase/<name>/`, outside the skill folder. A `showcase/` left inside a skill fails validation, and so does a `showcase/<name>/` with no skill. The Vite plugin `skillsPlugin` (`tools/build/skills-plugin.ts`) publishes them with the client build, never into `public/`: pictures become WebP at several widths with **sharp** (`publishedFiles` in `src/core/publish`), recordings are copied, and every name carries a hash of the original, so Caddy caches them for good and the page offers a `srcset`. In development the plugin makes each file when the browser asks for it, and an edit in `skills/` or `showcase/` reloads the page. The same plugin writes `sitemap.xml`, `robots.txt` and `llms.txt` (a Markdown map of the skills for AI assistants: page, install command and raw `SKILL.md` of each).
- The `name` must match the folder name, with lowercase letters, numbers and hyphens.
- `showcase/<name>/pagina.md` puts the skill on the site. Its `product` block holds what every page shows: `order`, `title`, `line`, `use`, `free`, the `example` (a folder beside it, `vitrine`) with its `labels` and `captions`, the measured `result` (the home page says it under the example), the `badge` (`new` or `updated`), `changes` (item, before, after), three `asks` and what it `does`. `category` groups it in the customer's area, `icon` is one of `SKILL_ICONS` in `src/contract/page.ts` and `news` is the latest change, with its date. A skill without `product` is valid but does not appear. Its numbers follow the rule of the examples: real, never made up. Update `news` when a skill changes in a way a customer would notice.
- A `showcase.md` may have a `caption`, the line that says what to look at in the pictures.
- The two sides of a `vitrine` are pictures of the same size (1500 × 844) or two Markdown files that start with the file's name.
- Showcase is optional. A skill without a showcase works normally, just without the before-and-after section.
- `antes` (before) and `depois` (after) can be markdown, an image (`.png`, `.jpg`, `.webp`) or a short silent recording (`.webm`) of the real result being used, with the same gestures on both sides.
- Markdown is rendered **at build time**, never in the browser, and sanitized there (`src/core/render/sanitize.ts`). The browser writes it only through `TrustedHtml`, whose Trusted Types policy (`build-html`) is the only one the CSP allows (`require-trusted-types-for 'script'`).
- Before-and-after examples must be **real**: the same prompt run without and with the skill. Never make up a result.
- The menu of the open pages links to every skill, and the prerender finds every skill page by following it.
- With no skills, the site shows a well-designed empty state.
- Code several skills share lives once in `kit/`. A skill that wants it creates `scripts/kit/` and runs `bun run sync:kit`, which copies there, with a header, only the kit files its scripts import (and what those import), and removes the copies it no longer uses; `validate:skills` fails when a copy differs from `kit/` or is not used. Edit `kit/`, never the copies.
- The skills run on the user's machine with Node's type stripping (Node 22.18 or later, as their `SKILL.md` says): their scripts use only erasable TypeScript and `node:*`, and are checked with `skills/tsconfig.json`. CI starts every command a `SKILL.md` runs on Node 22.18 (`tools/skills/smoke-node.ts`).

---

## Animations

- On the open pages, effects follow the scroll (`src/shared/motion`) and the engines draw on a canvas (`*.canvas.ts`). In the customer's area, motion answers a click, in under 300ms. An animation library only if CSS and canvas cannot do it, and ask first.
- The content is always there without the effect: it never waits for the scroll to be readable.
- **Always** respect `prefers-reduced-motion` and the setting of the account (`isCalm`): show the final state, with no effect.
- Interactions (slider, tabs) work with mouse, touch and keyboard.

---

## Commands

```sh
bun install                # install dependencies
bun run dev                # database (Docker), migrations and development server; --port 3100 to change it
bun run build              # build with prerender (skills plugin publishes the showcase media), then CSP + precompression
bun run preview            # serve the build with its server and database, at http://localhost:4173
bun run local:connect      # example of the command that connects a computer; --site http://localhost:3100

bun run lint               # oxlint (type-aware, TypeScript errors + quality plugin)
bun run lint:fix           # oxlint with auto-fix
bun run fmt                # oxfmt + lint:fix (also fixes Tailwind classes) + oxfmt
bun run fmt:check          # oxfmt --check
bun run typecheck          # tsrs and tsc across the five profiles
bun run test               # bun test, 4 files at a time, the slowest first
bun run test:timings       # the same, and saves how long each file took (balances the CI shards)
bun run test:rules         # checks that each lint rule fires
bun run check:structure    # file locations + Knip
bun run check:react        # React Doctor
bun run validate:skills    # validate skills/ (our validator, kit copies, TanStack Intent, Node smoke test)
bun run sync:kit           # copy the kit files each skill imports into its scripts/kit/

bun run check              # everything above; CI runs the same steps in parallel jobs
```

`bun run preview` serves `dist/client` the way Caddy would (files, folder indexes and 404), and the server of the build answers its calls. `AUTH_SECRET` of this computer is made the first time, in `.env.local`. The tests of `tools/server-tests` need the database running, and are left out without it (never in CI).

The `oxlint.config.ts` and `oxfmt.config.ts` configs need a Node that runs TypeScript installed on the machine and in CI (use the latest Node Current).

Before considering a task done, run `bun run check` and `bun run build`. Both must pass.

---

## Deploy

- Image defined in `infra/Dockerfile`, multi-stage: build with `oven/bun` at the `engines.bun` version (`bun ci` + `bun run build`), then `caddy:alpine` serving the static prerender output on port 80.
- The build context is the repository root (`.`).
- On Dokploy: Build Type `Dockerfile`, Docker File `infra/Dockerfile`, context `.`, port `80`.
- `infra/Caddyfile` with long, immutable caching for hashed files (`/assets/*`, `/showcase/*`), a day plus `stale-while-revalidate` for logos and icons in `public/`, revalidation for HTML and page data, and a custom 404 page.
- **This image has no server yet, so the account and the payment do not work in it.** Before the site opens: a final stage that runs the server of the build with Bun beside the files, `DATABASE_URL`, `AUTH_SECRET` and `SITE_URL` in Dokploy, the migrations before each deploy, the company that charges, the one that delivers the e-mails and Google's key.
- **Also before it opens**, none of it possible on one computer: limits by the address of the visitor too (today they are by account, so a stranger can lock the password of somebody for 15 minutes, and the limits of `connect` and `help` are shared by all); a purchase written before its charge is asked for, and the notices of the company read (`src/server/payment/gateway.ts`); a clock that calls `runWaitingDays` every day, instead of waiting for somebody to open the site; `NODE_ENV=production` on the server, or it reads the skills from the disk at each call; a largest size for what a call sends; and the record of accesses kept for the 6 months `/seus-dados` promises, since today a session is erased when the person signs out.

---

## When working in this repository

- Follow the style above even in small files and scripts.
- New logic code comes with a test; a component with interaction comes with an interaction test.
- Do not change the folder structure or add dependencies without a clear need; if you must, explain why.
- Commit messages, branch names and PR text in **English**, short, in the imperative (`Add comparison slider`).
