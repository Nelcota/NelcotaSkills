# NelcotaSkills

Site that shows the Claude skills in this repository, with a page for each skill, the command that installs it and an animated **before and after** demo of using the skill.

The site is generated **statically** (every route is prerendered at build time) and runs in a Caddy container on a VPS through Dokploy.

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
  contract/                   ← rules the core and the browser share: skill name, page data, media types, paths
  core/                       ← read, validate and render skills; no UI
    domain/                   ← Skill and Showcase types, frontmatter schemas, Result
    source/                   ← reads skills/ and showcase/ from disk
    catalog/                  ← loadCatalog(): read once per build, find(name)
    render/                   ← Markdown → sanitized HTML
    publish/                  ← which files a showcase picture is published as
    runtime/                  ← Bun's YAML and HTMLRewriter, read off the runtime
    __fixtures__/             ← test skills and showcases (never in skills/)
    index.ts
  modules/                    ← site features
    catalog/                  ← home page: listing, search, highlights, how to install
    skill/                    ← skill page
    showcase/                 ← before/after, slider, tabs, audit table, typing
    install/                  ← install command, copy button, assistants, questions, last call
  shared/
    ui/                       ← base components (icon, logo, headings, tabs)
    layout/                   ← site header, footer, page width, preloaded assets
    router/                   ← error pages, URL rewrites, route focus, section links
    html/                     ← TrustedHtml and its Trusted Types policy
    seo/                      ← page head, sitemap, robots.txt and llms.txt
    format/                   ← sizes and other display formatting
    illustration/             ← picture of a highlight tile
    motion/                   ← animation utilities + reduced motion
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
  testing/                    ← test DOM, test times and the preview static server

public/
infra/
  Dockerfile
  Caddyfile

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

### Dependency direction

```
routes → modules → core ─┐
           ↓             ↓
         shared  →   contract
```

- `contract` imports nothing but `zod`.
- `core` imports nothing from `modules`, `shared`, `routes`, `react` or from TanStack's React, Router or Start (`@tanstack/react-*`, `router-*`, `start-*`). TanStack Markdown and Highlight are framework-free and may be used.
- `shared` does not import from `modules`.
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

Role suffixes: `.service.ts` (pure logic), `.operations.ts` (server functions), `server/*.server.ts` (private build code), `.schema.ts` (validation), `.types.ts` (types), `.test.ts` (test).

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
- Reusable interaction logic becomes a hook in `hooks/`.
- Accessibility is not optional: semantic HTML, `aria-*` where needed, everything keyboard-operable.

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

**Dark theme only.** Tokens live in `src/styles/tokens.css`, in Tailwind's `@theme`. Use only them: no loose color, size or font in code.

### Typography: Geist

Geist for the interface and Geist Mono for code, hex values, file names and technical snippets.

| Token | Size | Weight | Use |
|---|---|---|---|
| `code` | up to 320px | 500 | the number of the error pages |
| `display` | up to 86px | 500 | the top of the home page and the last call to install (fluid) |
| `figure` | up to 120px | 500 | the number of the large highlight tile (fluid) |
| `title` | up to 54px | 500 | page titles (fluid) |
| `count` | 76px | 500 | the before and after count at the top of a skill page |
| `heading` | up to 40px | 500 | section titles (fluid) |
| `answer` | up to 38px | 400 | the chosen answer of the questions (fluid) |
| `stat` | 30px | 500 | the number of a small highlight tile |
| `subtitle` | 22px | 400 | leads, questions, titles inside panels |
| `headline` | 17px | 500 | card titles |
| `body` | 17px | 400 | running text |
| `label` | 15px | 400 | labels, metadata, tables |
| `button` | 17px | 500 | buttons: the `button` utility, a tall pill, with `button-primary` or `button-quiet`, and `button-small` |
| `note` | 14px | 400 | notes; nothing on the site goes below 14px |

Widths: `page` (90rem) is the only site column, with `px-gutter` on its sides: the bar, the hero and the logos share that line. `pt-section` is the room above a section.

### Shapes

The utilities live in `global.css` and only mix tokens:

- `tray`: the black, rounded tray that holds the cards of a section. Cards inside it are `rounded-card border border-border bg-card`.
- A section starts with `SectionHeading` (a white sentence and a gray one, centered) or with `NotchHeading` (`notch`), a small title that grows out of the tray.
- `tab-row`, `tab-notch` and `stage`: a row of tabs whose chosen one flows into the stage under it. On narrow screens they are pills that scroll sideways.
- `flag`: the mint tag that hangs from the bar at the top of a skill page. The home page has none.
- `grain` (mask of `public/grain.svg`), `halo`, `horizon` and `glow`: light in grain, for the rings, the top of the home page and the foot of every page.
- The catalog is a card with a dock under it (`dock`, `dock-bar`, `dock-item`, `dock-key`, `dock-note`): an item brings its skill to the card, and swells under the mouse (`useDock`). Below `xl` the dock stays at the foot of the screen while the catalog is in sight and scrolls sideways. `SkillLinks` keeps a hidden link to every skill page beside it.
- The card acts out what the skill finds (`FindingStage` in `modules/showcase`): the miss comes first and is put right once. Each scene is drawn with `scene-parts.tsx` and moves only with CSS transitions, under `group-data-fixed/scene`.
- The mosaic (`MosaicSection`) is one tray of tiles: rows of 21rem, four columns on a wide screen, two on a tablet and one on a phone.
- `BrandLogo` shows an assistant's logo from `public/brands` in its official colors (Cursor and GitHub Copilot are white: their marks have no color); `BrandMark` paints one in the text color, for GitHub in the bar.
- `PanelBackdrop`: the panel behind the right half of the top of a page.

### Colors

| Token | Hex | Use |
|---|---|---|
| `bg` | `#080808` | the page, and code inside cards |
| `tray` | `#000000` | trays that hold the cards |
| `card` | `#0F0F10` | cards, stages, the bar |
| `surface` | `#141415` | windows and rows inside a card |
| `raised` | `#1C1C1E` | chosen row, prompt bubble, quiet buttons |
| `border` / `border-strong` | `#232325` / `#2F2F32` | edge of cards / of windows and quiet buttons |
| `field-edge` | `#6A6A72` | edge of text fields (3:1 on the page) |
| `line` / `tint` | white at 11% / 6% | thin dividers / subtle fill |
| `scrim` | `bg` at 88% | veil behind a dialog |
| `mint-tint` / `mint-edge` | mint at 12% / 40% | fill and outline of the "with the skill" side and of the selection |
| `added-tint` / `removed-tint` | `success` / `error` at 12% | added and removed lines of a diff |
| `text` / `text-soft` / `text-muted` | `#F0F0F0` / `#D4D4D4` / `#969699` | titles and body / text on pictures and in tables / supporting text |
| `button` / `primary` / `on-primary` | `#D6D6D8` / `#FFFFFF` / `#080808` | primary button at rest / under the pointer / its text |
| `mint` / `on-mint` | `#7CF5C8` / `#06130E` | main accent: focus, links, "with the skill" side / text on it |
| `pink` | `#FFB3D1` | secondary accent: the skill's name in a command |
| `error` / `success` / `warning` | `#FF9BB5` / `#3FCF8E` / `#FFC457` | errors and what a check found / confirmations / attention |
| `paper` / `ink` / `ink-strong` / `ink-mint` | light tones | the sheet of paper that shows a `SKILL.md` |

### Color rules

- No loose opacity (`text-text/80`, `border-primary/12`): use the tokens above.
- Depth only with `shadow-window` (windows resting on the page) and `shadow-float` (floating bars).

- Minimum AA contrast for all text.
- In the before and after: the "without the skill" side uses neutral tones (`text-muted`, `border`); the "with the skill" side gets the `mint` accent.
- The focus ring uses `mint` and is always visible.
- The picture in `src/shared/illustration` (the reading sage, in gray) belongs to a highlight tile. It is imported from `#shared/illustration`, never put in `public/`, so Vite hashes its name and it caches for good.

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
- `showcase/<name>/pagina.md` (optional) gives the skill page a plain-language title and sentence, in the frontmatter: `headline` and `summary`. Without it, the page uses a generic title and the `description`. Its optional `category` files the skill under a filter of the catalog: the filters are the categories in use, so reuse one of them (`Casos extremos`, `Código`, `Interação`, `Visual`) before writing a new one. A skill without it appears only under "Todas". The other optional fields feed the menu, the home page and the top of the skill page: `tagline` (at most 32 characters, what the skill cares about, shown beside its name in the menu), `icon` (one of `SKILL_ICONS` in `src/contract/page.ts`), `featured` (the skill the home page tells its steps with), `finding` (what the dock and its card act out: a `scene` of `SKILL_SCENES`, the `item` that was wrong and, in at most 20 characters each, how it was `before` and `after`; without it the card shows the example), `audit` (rows a real run measured, before and after), `highlight` (a tile with one number of a real example; its `photo` art is the large one, and shows the example without the skill) and `news` (the latest change, with its date). Their numbers follow the rule of the examples: real, never made up. Update `news` when a skill changes in a way a visitor would notice.
- A `showcase.md` may have a `caption`, the line that says what to look at in the pictures.
- Two wide pictures of known size share one slider; phone screens and texts go side by side.
- Showcase is optional. A skill without a showcase works normally, just without the before-and-after section.
- `antes` (before) and `depois` (after) can be markdown, an image (`.png`, `.jpg`, `.webp`) or a short silent recording (`.webm`) of the real result being used, with the same gestures on both sides.
- Markdown is rendered **at build time**, never in the browser, and sanitized there (`src/core/render/sanitize.ts`). The browser writes it only through `TrustedHtml`, whose Trusted Types policy (`build-html`) is the only one the CSP allows (`require-trusted-types-for 'script'`).
- Before-and-after examples must be **real**: the same prompt run without and with the skill. Never make up a result.
- The dock shows every match, and scrolls sideways when they do not fit. The home page has a link to every skill in its HTML, hidden: the prerender finds every skill page by following them.
- With no skills, the site shows a well-designed empty state.
- Code several skills share lives once in `kit/`. A skill that wants it creates `scripts/kit/` and runs `bun run sync:kit`, which copies there, with a header, only the kit files its scripts import (and what those import), and removes the copies it no longer uses; `validate:skills` fails when a copy differs from `kit/` or is not used. Edit `kit/`, never the copies.
- The skills run on the user's machine with Node's type stripping (Node 22.18 or later, as their `SKILL.md` says): their scripts use only erasable TypeScript and `node:*`, and are checked with `skills/tsconfig.json`. CI starts every command a `SKILL.md` runs on Node 22.18 (`tools/skills/smoke-node.ts`).

---

## Animations

- Order of preference: **CSS** (including view transitions) → our own TypeScript hook. An animation library only if neither works, and ask first.
- List → skill page transition through TanStack Router's view transition (`viewTransition` on the card's `Link`) and the same `view-transition-name` on the name in the dock and on the flag of the skill page. React's `<ViewTransition>` does not fire here: the router updates state outside a transition React can animate.
- Sections do not animate when entering the screen: content appears ready. The only entrance is at the top of the page (hero and skill header), with a stagger of at most 30ms per item.
- **Always** respect `prefers-reduced-motion`: show the final state, with no effect.
- Interactions (slider, toggle) work with mouse, touch and keyboard.
- Animation utilities live in `src/shared/motion/`.

---

## Commands

```sh
bun install                # install dependencies
bun run dev                # development server
bun run build              # build with prerender (skills plugin publishes the showcase media), then CSP + precompression
bun run preview            # serve the build locally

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

`bun run preview` serves `dist/client` the way Caddy would (files, folder indexes and 404).

The `oxlint.config.ts` and `oxfmt.config.ts` configs need a Node that runs TypeScript installed on the machine and in CI (use the latest Node Current).

Before considering a task done, run `bun run check` and `bun run build`. Both must pass.

---

## Deploy

- Image defined in `infra/Dockerfile`, multi-stage: build with `oven/bun` at the `engines.bun` version (`bun ci` + `bun run build`), then `caddy:alpine` serving the static prerender output on port 80.
- The build context is the repository root (`.`).
- On Dokploy: Build Type `Dockerfile`, Docker File `infra/Dockerfile`, context `.`, port `80`.
- `infra/Caddyfile` with long, immutable caching for hashed files (`/assets/*`, `/showcase/*`), a day plus `stale-while-revalidate` for logos and icons in `public/`, revalidation for HTML and page data, and a custom 404 page.
- If the site ever needs something dynamic (login, counter), switch the final stage to run the TanStack Start server with Bun. The rest of the setup stays the same.

---

## When working in this repository

- Follow the style above even in small files and scripts.
- New logic code comes with a test; a component with interaction comes with an interaction test.
- Do not change the folder structure or add dependencies without a clear need; if you must, explain why.
- Commit messages, branch names and PR text in **English**, short, in the imperative (`Add comparison slider`).
