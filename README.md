<div align="center">

<img src="public/og.jpg" alt="NelcotaSkills" width="100%" />

# NelcotaSkills

**Skills for AI assistants, with proof that they work.**

Every skill has its own page, a one-line install command and a real **before and after**:
the same request sent to the assistant without and with the skill.

[**skills.nelcota.com**](https://skills.nelcota.com) · [Skills](#-skills) · [Getting started](#-getting-started) · [Adding a skill](#-adding-a-skill) · [Deploy](#-deploy)

<br />

![Bun](https://img.shields.io/badge/Bun-1.4-14151a?style=flat-square&logo=bun&logoColor=white)
![TanStack Start](https://img.shields.io/badge/TanStack_Start-static-14151a?style=flat-square&logo=reactquery&logoColor=FF4154)
![React](https://img.shields.io/badge/React-19.3-14151a?style=flat-square&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-8-14151a?style=flat-square&logo=vite&logoColor=646CFF)
![TypeScript](https://img.shields.io/badge/TypeScript-7-14151a?style=flat-square&logo=typescript&logoColor=3178C6)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-14151a?style=flat-square&logo=tailwindcss&logoColor=06B6D4)
![Oxc](https://img.shields.io/badge/Oxlint_+_Oxfmt-14151a?style=flat-square&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-14151a?style=flat-square)](LICENSE)

</div>

---

## ✦ What it is

A static catalog of the skills in this repository. They follow the `SKILL.md` format and work in **Claude**, **Codex**, **Gemini**, **Cursor**, **GitHub Copilot** and any agent that reads that format.

- **One page per skill**, generated from the skill's own folder in `skills/`
- **One command to install** with the [skills CLI](https://github.com/vercel-labs/skills), without the demo files
- **Before and after** as screenshots that open large, side-by-side recordings or text being typed out
- **No code to publish**: create the folder and the build does the rest
- **Static end to end**: every route is prerendered and served by Caddy

The site itself is in Brazilian Portuguese.

## ✦ Skills

| Skill                                                                      | What it does                                                                                                      |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Visual**                                                                 |                                                                                                                   |
| [nelcota-sidebar](https://skills.nelcota.com/skills/nelcota-sidebar)       | Builds an app's side menu with icons, labels and counters on shared lines: open, collapsed or as a mobile drawer. |
| [nelcota-inkline](https://skills.nelcota.com/skills/nelcota-inkline)       | Finds what sits a few pixels off the line and fixes the CSS rule behind it.                                       |
| [nelcota-contrast](https://skills.nelcota.com/skills/nelcota-contrast)     | Measures contrast in the painted pixels, text over photos included, and fixes the color that fails.               |
| **Interaction**                                                            |                                                                                                                   |
| [nelcota-clicks](skills/nelcota-clicks)                                    | Clicks everything that looks clickable and fixes the dead buttons, links and menus.                               |
| [nelcota-focus](https://skills.nelcota.com/skills/nelcota-focus)           | Goes through the page with real key presses and fixes lost, hidden or trapped focus.                              |
| [nelcota-forms](https://skills.nelcota.com/skills/nelcota-forms)           | Fills and submits a form the way people do, then fixes autofill, masks, errors and lost data.                     |
| [nelcota-back](https://skills.nelcota.com/skills/nelcota-back)             | Checks what a screen forgets after Back, reload or a shared link: search, filters, page, scroll.                  |
| [nelcota-complete](https://skills.nelcota.com/skills/nelcota-complete)     | Finds the actions a request never mentions (fix, delete, select all) and tries every button in a real browser.    |
| **Edge cases**                                                             |                                                                                                                   |
| [nelcota-slow](skills/nelcota-slow)                                        | Uses a page on a weak signal and fixes endless loading, answers out of order and saves sent twice.                |
| [nelcota-chaos](https://skills.nelcota.com/skills/nelcota-chaos)           | Runs a page with huge names, empty lists, a failing API and small screens, and fixes what breaks.                 |
| [nelcota-lists](https://skills.nelcota.com/skills/nelcota-lists)           | Keeps a list fast with thousands of items without breaking search, totals or "select all".                        |
| **Code**                                                                   |                                                                                                                   |
| [nelcota-rigor](https://skills.nelcota.com/skills/nelcota-rigor)           | Reads your diff and lists every place the same value, name or mistake still is.                                   |
| [nelcota-docs-first](https://skills.nelcota.com/skills/nelcota-docs-first) | Looks for what the platform or an installed package already does before writing code by hand.                     |
| [nelcota-types](https://skills.nelcota.com/skills/nelcota-types)           | Finds where TypeScript types claim what nothing checks, and fixes it at the source.                               |

### Install

Run this in your project, with the name of the skill you want:

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-sidebar
```

It asks which assistants to install to. Add `-g` to install for every project. After that, ask for what you need as usual: the assistant picks the skill up when the request matches it.

**What the skills need:** `nelcota-docs-first` and `nelcota-lists` are instructions only. The others also run scripts, with nothing else to install:

- **Node 22.18 or later**. Bun works too, except for `nelcota-types`.
- **Chrome, Edge or another Chromium**, except for `nelcota-types`, which opens no browser.

<details>
<summary><b>See a before and after</b> (nelcota-sidebar)</summary>
<br />

The same request, without and with the skill: a sidebar for a task app, with a logo, items with counters, a collapsible projects section and a button to show only the icons ([full prompt](showcase/nelcota-sidebar/aberta-medida/showcase.md), in Portuguese).

The lines come from the `nelcota-inkline` audit: green is aligned, red is off the line. It found 4 misses without the skill and none with it, only a warning (orange) on a button outside the sidebar.

|                                                                Without the skill                                                                |                                                        With the skill                                                         |
| :---------------------------------------------------------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------------------------------------------: |
| <img src="showcase/nelcota-sidebar/aberta-medida/antes.png" alt="Sidebar made without the skill, with 4 items marked in red as off the line" /> | <img src="showcase/nelcota-sidebar/aberta-medida/depois.png" alt="Sidebar made with the skill, with nothing marked in red" /> |

</details>

## ✦ Getting started

**Requirements:** [Bun](https://bun.sh) at the version in `engines.bun` of `package.json`, and **Node Current** (Oxlint and Oxfmt load their `.ts` configs with it).

```sh
bun install
bun run dev        # http://localhost:3000; it needs Docker running, for the database
```

To see the site with the test skills instead of the ones in `skills/`:

```sh
SKILLS_DIR=src/core/__fixtures__/valid/skills bun run dev
```

### Commands

| Command                   | What it does                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `bun run dev`             | Starts the database and the dev server; an edit in `skills/` or `showcase/` reloads the page |
| `bun run build`           | Builds the site in `dist/client`, showcase images included                                   |
| `bun run preview`         | Serves the build with its server and database, at `http://localhost:4173`                    |
| `bun run check`           | The same checks CI runs, one after the other                                                 |
| `bun run fmt`             | Formats, fixes lint and sorts Tailwind classes                                               |
| `bun run validate:skills` | Validates `skills/` and `showcase/`                                                          |
| `bun run sync:kit`        | Copies the shared scripts in `kit/` into the skills that use them                            |

<details>
<summary>What <code>bun run check</code> covers</summary>
<br />

| Step                                                         | Tool                                          |
| ------------------------------------------------------------ | --------------------------------------------- |
| Folder structure and dead code                               | `check:structure` + Knip                      |
| Formatting                                                   | Oxfmt                                         |
| Type-aware lint, React, a11y, Tailwind classes and own rules | Oxlint + better-tailwindcss + `tools/quality` |
| Component health                                             | React Doctor                                  |
| Types in all five profiles                                   | tsrs + tsc                                    |
| Tests and lint rule tests                                    | Bun Test + Testing Library                    |
| Skill content, kit copies and scripts starting on Node       | `validate:skills` + TanStack Intent           |

</details>

## ✦ Adding a skill

No code changes. Content only.

```
skills/<name>/          ← everything here is installed
├─ SKILL.md            ← required
├─ LICENSE             ← a copy of the root LICENSE
├─ README.md           ← what it is, for people reading on GitHub
├─ agents/openai.yaml  ← the name and text Codex shows
├─ references/ …       ← whatever the skill uses
└─ scripts/ …

showcase/<name>/        ← optional, only the site reads it
├─ pagina.md           ← page headline, summary, category, icon and home page data
└─ <example>/
   ├─ showcase.md      ← title, prompt and caption
   ├─ antes.(md|png|jpg|webp|webm)    ← before
   └─ depois.(md|png|jpg|webp|webm)   ← after
```

The examples live outside the skill folder because the install copies that folder whole: anything inside it lands in the user's skills folder. The showcase file names (`pagina`, `antes`, `depois`) are in Portuguese and must be kept as they are.

**1. Create `SKILL.md`** with the frontmatter. The `name` matches the folder name (lowercase letters, numbers and hyphens) and becomes the URL `/skills/<name>`.

```md
---
name: nelcota-example
description: Use when… Say when the agent should use it, then what it does.
license: MIT
---
```

Copy the root [`LICENSE`](LICENSE) into the skill folder too: the install takes only that folder, and the MIT license asks for its notice to travel with every copy.

For Codex, add `agents/openai.yaml`. The `short_description` has at most 64 characters, and the `default_prompt` must call the skill as `$<name>`:

```yaml
interface:
  display_name: 'Nelcota Example'
  short_description: 'What the skill does, in one line'
  brand_color: '#7CF5C8'
  default_prompt: 'Use $nelcota-example to …'
```

To use the shared scripts in `kit/`, such as the browser launcher, create an empty `scripts/kit/` folder in it, import from it (`./kit/browser.ts`) and run `bun run sync:kit`: it copies the files the skill imports and removes the ones it no longer uses. Edit them in `kit/`, never in the copies.

**2. (Optional) Give the page a plain-language title** with `showcase/<name>/pagina.md`:

```md
---
headline: Ask for a sidebar. It comes out aligned.
summary: This skill teaches your AI assistant to build an app sidebar.
tagline: Aligned sidebar
category: Visual
icon: sidebar
---
```

The site is in Portuguese, so write these texts in Portuguese too.

`category` is optional and becomes a filter in the catalog. Reuse one that exists (`Casos extremos`, `Código`, `Interação`, `Visual`) when it fits. `icon` is one of the names in `SKILL_ICONS` ([`src/contract/page.ts`](src/contract/page.ts)).

For the home page, a skill may also have `featured`, `audit`, `highlight` and `news`: see [`nelcota-contrast`](showcase/nelcota-contrast/pagina.md). Their numbers must come from a real run.

**3. (Optional) Add before-and-after examples** in `showcase/<name>/`, each in its own folder with a `showcase.md`:

```md
---
title: Expanded sidebar
prompt: Create the sidebar for a task management app…
caption: The red marks are the items off the line.
---
```

| Files       | How it shows up                                                                              |
| ----------- | -------------------------------------------------------------------------------------------- |
| Two images  | One slider over both, or side by side when they are phone screens; a button opens them large |
| Two `.webm` | Side-by-side recordings, muted, started together                                             |
| Two `.md`   | Two panels, with the skill's result being typed out                                          |

Both files of an example must be of the same kind.

**4. Validate:**

```sh
bun run validate:skills
```

If something is missing, the message names the file and the field.

> [!IMPORTANT]
> Examples must be **real**: the same prompt run without and with the skill. Never a made-up result.

## ✦ How it works

```mermaid
flowchart LR
    A["skills/ + showcase/"] --> B["src/core<br/>reads and validates"]
    B --> C["tools/build<br/>showcase images"]
    B --> D["static<br/>server functions"]
    D --> E["prerender<br/>of every route"]
    C --> F["dist/client"]
    E --> F
    F --> G["Caddy"]
```

- **`src/core`** is plain TypeScript: it knows nothing about React or the router, and is used by both the site and the build scripts.
- **`src/modules`** is organized by feature: `catalog`, `skill`, `showcase` and `install`.
- **`src/contract`** holds the few rules the core and the browser share, such as the skill name pattern and the install command.
- **`src/routes`** only declares the `loader` and renders. Data is resolved at build time, and markdown is rendered at build time, never in the browser.

```
routes → modules → core ─┐
           ↓             ↓
         shared  →   contract
```

The dependency direction is enforced by Oxlint and `check:structure`. The full code, naming and design rules are in [`CLAUDE.md`](CLAUDE.md).

## ✦ Design

Dark theme, **Geist** and **Geist Mono** type, and every value taken from the tokens in [`src/styles/tokens.css`](src/styles/tokens.css). The "without the skill" side uses neutral tones; the "with the skill" side gets the mint highlight.

Every animation respects `prefers-reduced-motion`, and the image viewer, tabs and menu work with mouse, touch and keyboard.

## ✦ Deploy

The image in [`infra/Dockerfile`](infra/Dockerfile) is multi-stage: `oven/bun` builds the site and `caddy:alpine` serves `dist/client` on port 80, with long caching for hashed files, while HTML is checked for a new version on every visit.

Every push to `main` goes live through [CI](.github/workflows/ci.yml): it runs the checks, the tests and the image build side by side, and only when all of them pass asks Dokploy to deploy. Dokploy's own autodeploy stays off.

**On Dokploy**

| Field               | Value              |
| ------------------- | ------------------ |
| Build Type          | `Dockerfile`       |
| Docker File         | `infra/Dockerfile` |
| Docker Context Path | `.`                |
| Port                | `80`               |

**Locally**

```sh
docker build -f infra/Dockerfile -t nelcota-skills .
docker run --rm -p 8080:80 nelcota-skills
```

## ✦ Updates

The project always uses the latest version of everything, not LTS. Renovate opens the updates; to update by hand:

```sh
bun update --latest
bun run check
bun run build
```

## ✦ License

[MIT](LICENSE): the skills and the site's code can be used, changed and shared, as long as the license notice goes along.

<br />

<div align="center">
<sub>Made by <a href="https://skills.nelcota.com">Nelcota</a></sub>
</div>
