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
- **Before and after** with a comparison slider, side-by-side videos or text being typed out
- **No code to publish**: create the folder and the build does the rest
- **Static end to end**: every route is prerendered and served by Caddy

The site itself is in Brazilian Portuguese.

## ✦ Skills

| Skill                                                                    | What it does                                                                                                                                     |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [**nelcota-sidebar**](https://skills.nelcota.com/skills/nelcota-sidebar) | Builds an app sidebar with icons, labels and counters aligned on shared axes: expanded, collapsed, as a rail with a panel or as a mobile drawer. |
| [**nelcota-inkline**](https://skills.nelcota.com/skills/nelcota-inkline) | Measures in the browser where icons and text actually sit, finds what drifted off the line by a few pixels and fixes the CSS rule behind it.     |

Install one in your project with the [skills CLI](https://github.com/vercel-labs/skills); it asks which assistants to install to (add `-g` for every project):

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-sidebar
```

<details>
<summary><b>See a before and after</b> (nelcota-sidebar)</summary>
<br />

> Create the sidebar for a task management app, with a workspace, items with counters, a collapsible projects section and a button to show only the icons.

|                                             Without the skill                                             |                                             With the skill                                              |
| :-------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------: |
| <img src="showcase/nelcota-sidebar/sidebar-aberta/antes.png" alt="Sidebar generated without the skill" /> | <img src="showcase/nelcota-sidebar/sidebar-aberta/depois.png" alt="Sidebar generated with the skill" /> |

</details>

## ✦ Getting started

**Requirements:** [Bun](https://bun.sh) at the version in `engines.bun` of `package.json`, and **Node Current** (Oxlint and Oxfmt load their `.ts` configs with it).

```sh
bun install
bun run dev        # http://localhost:3000
```

With no skills in `skills/`, you can still see the site with the test skills:

```sh
SKILLS_DIR=src/core/__fixtures__/valid/skills bun run dev
```

### Commands

| Command                   | What it does                                                     |
| ------------------------- | ---------------------------------------------------------------- |
| `bun run dev`             | Copies the showcase images and starts the dev server             |
| `bun run build`           | Copies the showcase images and builds the site in `dist/client`  |
| `bun run preview`         | Serves the build the way Caddy would, at `http://localhost:4173` |
| `bun run check`           | Everything CI runs, in the same order                            |
| `bun run fmt`             | Formats, fixes lint and sorts Tailwind classes                   |
| `bun run validate:skills` | Validates the `skills/` folder                                   |

<details>
<summary>What <code>bun run check</code> covers</summary>
<br />

| Step                                       | Tool                        |
| ------------------------------------------ | --------------------------- |
| Folder structure and dead code             | `check:structure` + Knip    |
| Formatting                                 | Oxfmt                       |
| Type-aware lint, React, a11y and own rules | Oxlint + `tools/quality`    |
| Component health                           | React Doctor                |
| Tailwind classes                           | Oxlint + better-tailwindcss |
| Types in all three profiles                | tsrs + tsc                  |
| Tests and lint rule tests                  | Bun Test + Testing Library  |
| Skill content                              | `validate:skills` + Intent  |

</details>

## ✦ Adding a skill

No code changes. Content only.

```
skills/<name>/          ← everything here is installed
├─ SKILL.md            ← required
├─ LICENSE             ← a copy of the root LICENSE
└─ references/ …       ← whatever the skill uses

showcase/<name>/        ← optional, only the site reads it
├─ pagina.md           ← page headline, summary and category
└─ <example>/
   ├─ showcase.md      ← title and prompt
   ├─ antes.(md|png|jpg|webp|webm)    ← before
   └─ depois.(md|png|jpg|webp|webm)   ← after
```

The examples live outside the skill folder because the install copies that folder whole: anything inside it lands in the user's skills folder. The showcase file names (`pagina`, `antes`, `depois`) are in Portuguese and must be kept as they are.

**1. Create `SKILL.md`** with the frontmatter. The `name` matches the folder name (lowercase letters, numbers and hyphens) and becomes the URL `/skills/<name>`.

```md
---
name: nelcota-example
description: What the skill does and when the agent should use it.
license: MIT
---
```

Copy the root [`LICENSE`](LICENSE) into the skill folder too: the install takes only that folder, and the MIT license asks for its notice to travel with every copy.

**2. (Optional) Give the page a plain-language title** with `showcase/<name>/pagina.md`:

```md
---
headline: Ask for a sidebar. It comes out aligned.
summary: This skill teaches your AI assistant to build an app sidebar.
category: Visual
---
```

`category` is optional and becomes a filter in the catalog. Reuse one that exists (`Casos extremos`, `Código`, `Interação`, `Visual`) when it fits.

**3. (Optional) Add before-and-after examples** in `showcase/<name>/`, each in its own folder with a `showcase.md`:

```md
---
title: Expanded sidebar
prompt: Create the sidebar for a task management app…
---
```

| Files       | How it shows up                                     |
| ----------- | --------------------------------------------------- |
| Two images  | Comparison slider                                   |
| Two `.webm` | Side-by-side videos, muted                          |
| Two `.md`   | Two panels, with the skill's result being typed out |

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
    B --> C["tools/skills<br/>showcase images"]
    B --> D["static<br/>server functions"]
    D --> E["prerender<br/>of every route"]
    C --> F["dist/client"]
    E --> F
    F --> G["Caddy"]
```

- **`src/core`** is plain TypeScript: it knows nothing about React or the router, and is used by both the site and the build scripts.
- **`src/modules`** is organized by feature: `catalog`, `skill`, `showcase` and `install`.
- **`src/routes`** only declares the `loader` and renders. Data is resolved at build time, and markdown is rendered at build time, never in the browser.

```
routes → modules → core
           ↓
         shared
```

The dependency direction is enforced by Oxlint and `check:structure`. The full code, naming and design rules are in [`CLAUDE.md`](CLAUDE.md) (in Portuguese).

## ✦ Design

Dark theme, **Geist** and **Geist Mono** type, and every value taken from the tokens in [`src/styles/tokens.css`](src/styles/tokens.css). The "without the skill" side uses neutral tones; the "with the skill" side gets the mint highlight.

Every animation respects `prefers-reduced-motion`, and the slider, tabs and menu work with mouse, touch and keyboard.

## ✦ Deploy

The image in [`infra/Dockerfile`](infra/Dockerfile) is multi-stage: `oven/bun` builds the site and `caddy:alpine` serves `dist/client` on port 80, with long caching for hashed assets and no caching for HTML.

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
