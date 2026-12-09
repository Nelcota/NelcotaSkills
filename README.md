# Nelcota Skills

Skills for coding agents, maintained by Nelcota.

## Skills

| Skill | What it does |
|---|---|
| [`nelcota-modern-typescript`](nelcota-modern-typescript/SKILL.md) | Models types, implements features, and configures tooling with modern TypeScript, Node.js, and ESM. |
| [`nelcota-gridlines`](nelcota-gridlines/SKILL.md) | Measures visual alignment and card gaps with guides, screenshots, and JSON reports. |
| [`nelcota-design-system-audit`](nelcota-design-system-audit/SKILL.md) | Audits spacing tokens and component variants on one screen, with evidence from the code. |
| [`nelcota-cursor-audit`](nelcota-cursor-audit/SKILL.md) | Checks mouse cursors on controls, clickable areas, drag gestures, and resize handles. |
| [`nelcota-screen-sheet`](nelcota-screen-sheet/SKILL.md) | Discovers routes and captures them at phone, tablet, and desktop sizes in contact sheets that flag overflow and errors. |

## Installation

Using the [`skills` CLI](https://skills.sh):

```bash
# Install all skills globally
npx skills add Nelcota/NelcotaSkills -g

# Install a single skill
npx skills add Nelcota/NelcotaSkills --skill nelcota-modern-typescript -g
```

Omit `-g` to install in the current project. The CLI asks which agents should get the skills. Use `-a <agent>` to select an agent directly.

Skill identifiers use the `nelcota-` prefix. When updating an older installation, use the new name in installation commands and invocations.

### Manual installation

Clone the repository and copy or symlink the skill folder into your agent's skills directory.

```bash
git clone https://github.com/Nelcota/NelcotaSkills.git
```

## Structure

```text
<skill-name>/
├── SKILL.md          # frontmatter (name, description) and instructions
└── references/       # material loaded on demand
```

## Contributing

- Give each skill its own folder with the `nelcota-` prefix and the same name as the `name` field in `SKILL.md`.
- Write a specific frontmatter `description` so the agent knows when to load the skill.
- Verify code examples with the version specified in the documentation.

The scripts and tests use TypeScript ESM (`.mts`) and run directly on Node.js 26. Install the dependencies and Playwright's Chromium to verify the project.

```bash
npm ci
npx playwright install chromium
npm run check
```

`npm run check` runs strict TypeScript checking and the Chromium test suite.
GitHub Actions runs the same command for pull requests targeting `main` and for pushes to `main`.

## License

[MIT](LICENSE) © Nelcota

Nelcota Gridlines is derived from [pritamux/gridlines](https://github.com/pritamux/gridlines) by Pritam Paul and includes the spacing check proposed by [emanuelsc3s in PR #3](https://github.com/pritamux/gridlines/pull/3). The original MIT notice is in [`nelcota-gridlines/LICENSE`](nelcota-gridlines/LICENSE).
