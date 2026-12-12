<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.svg">
    <img alt="Nelcota logo" src=".github/assets/logo-light.svg" width="88" height="88">
  </picture>

  <h1>Nelcota Skills</h1>
  <p>Skills for web interface audits, application security, TypeScript and async code, readability, and conversion copywriting.</p>

  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#update-all-nelcota-skills">Update all Nelcota skills</a> ·
    <a href="#skill-catalog">Skill catalog</a> ·
    <a href="#contributing">Contributing</a>
  </p>
</div>

## Quick start

Install the collection globally with the [Skills CLI](https://skills.sh/docs/cli). The CLI prompts you to choose which agents receive the skills.

```bash
npx skills add Nelcota/NelcotaSkills -g
```

To install a single skill, pass its name from the catalog.

```bash
npx skills add Nelcota/NelcotaSkills --skill nelcota-modern-typescript -g
```

Omit `-g` to install in the current project. Pass `-a <agent>` to select an agent directly. When updating an older installation, use the current `nelcota-` skill names in commands and prompts.

<details>
<summary>Manual installation</summary>

```bash
git clone https://github.com/Nelcota/NelcotaSkills.git
```

Copy or symlink the entire skill folder into your agent’s skills directory so its references and scripts stay available.

</details>

## Update all Nelcota skills

If Codex or Claude uses links to this clone, run the following from the repository root on `main` with Node.js 26 or later.

```bash
npm run update:skills
```

The command fast-forwards the clone from `origin/main`. Existing links pick up the changes immediately. It also links newly published skills for agents already linked to this clone and leaves separate copies untouched.

For a global [Skills CLI installation](https://github.com/vercel-labs/skills/blob/main/docs/commands.md#skills-update), run this from any directory.

```bash
npx skills update -g --source Nelcota/NelcotaSkills --discover
```

For a project installation, run the same command from the project directory with `-p` instead of `-g`. Omit `--discover` to update only the skills you already installed.

## Skill catalog

Name a skill in your prompt and share the screen, route, code, or copy brief relevant to the task.

| Skill | What it does | Example prompt |
| --- | --- | --- |
| [`nelcota-copywriting`](nelcota-copywriting/SKILL.md) | Creates, reviews, and rewrites conversion copy for ads, sales pages, VSLs, emails, quizzes, and chatbots using audience awareness, a credible mechanism, and evidence that supports the promise. Includes guidance on advertising in Brazil. | “Use `nelcota-copywriting` to review this ad and rewrite the landing-page opening so it follows through on the same promise.” |
| [`nelcota-code-readability`](nelcota-code-readability/SKILL.md) | Formats, reviews, and refactors React and TypeScript, including schema and configuration objects, for readability without changing behavior, and can enforce JSX spacing with Oxlint. | “Use `nelcota-code-readability` to format this component so the props, handlers, and JSX are easy to scan.” |
| [`nelcota-modern-typescript`](nelcota-modern-typescript/SKILL.md) | Guides type modeling, runtime validation, ESM, and tooling for your compiler and runtime. | “Use `nelcota-modern-typescript` to review the types and validation at this API boundary.” |
| [`nelcota-security-audit`](nelcota-security-audit/SKILL.md) | Reviews web and API protections, containment and recovery. Tracks evidence and gaps by area or individual OWASP ASVS 5.0.0 requirement. | “Use `nelcota-security-audit` to review this export workflow, check revocation before dispatch and report what remains untested.” |
| [`nelcota-null-checks`](nelcota-null-checks/SKILL.md) | Audits, fixes and simplifies JavaScript and TypeScript guards, defaults, coercion and numeric bounds. Includes a [type-aware scanner](nelcota-null-checks/references/scanner.md) and a [behavior matrix](nelcota-null-checks/examples/behavior-matrix.mts). | “Use `nelcota-null-checks` to fix this update so omission keeps the old value, null clears it and zero is saved.” |
| [`nelcota-gridlines`](nelcota-gridlines/SKILL.md) | Measures alignment and spacing in the browser with guides, screenshots, and JSON reports. | “Use `nelcota-gridlines` to measure card gaps and check whether toolbar controls align.” |
| [`nelcota-design-system-audit`](nelcota-design-system-audit/SKILL.md) | Traces spacing and shared component variants to design system tokens and definitions. | “Use `nelcota-design-system-audit` to check the spacing and button variants on the settings screen.” |
| [`nelcota-color-audit`](nelcota-color-audit/SKILL.md) | Measures text, field, icon, and focus indicator contrast in the browser across themes and hover, focus, and active states. | “Use `nelcota-color-audit` to check contrast on the settings screen in light and dark mode, including hover and focus.” |
| [`nelcota-cursor-audit`](nelcota-cursor-audit/SKILL.md) | Checks cursor feedback on controls, clickable regions, drag gestures, and resize handles. | “Use `nelcota-cursor-audit` to check the clickable rows and resize handles in this table.” |
| [`nelcota-keyboard-audit`](nelcota-keyboard-audit/SKILL.md) | Verifies keyboard navigation and focus through a modal or dialog. | “Use `nelcota-keyboard-audit` to check Tab order, Escape, and focus return in this dialog.” |
| [`nelcota-form-audit`](nelcota-form-audit/SKILL.md) | Verifies field errors, data preservation, and duplicate submission handling. | “Use `nelcota-form-audit` to check the registration form after a server error.” |
| [`nelcota-async-state-audit`](nelcota-async-state-audit/SKILL.md) | Checks loading, refresh, cancellation, empty results, error recovery, and out-of-order responses in data views. | “Use `nelcota-async-state-audit` to check whether an earlier order search can overwrite the latest results.” |
| [`nelcota-mutation-audit`](nelcota-mutation-audit/SKILL.md) | Checks optimistic updates and rollback, repeated clicks, undo for destructive actions, and derived counters when a screen changes saved data. | “Use `nelcota-mutation-audit` to check whether a failed save rolls back the task checkbox and the open count.” |
| [`nelcota-async-audit`](nelcota-async-audit/SKILL.md) | Reviews latency, concurrency, Promise handling, and background jobs in JavaScript and TypeScript. Includes an optional [type-aware scanner](nelcota-async-audit/references/scanner.md). | “Use `nelcota-async-audit` to review this route and show what can run concurrently or finish after the response.” |
| [`nelcota-screen-sheet`](nelcota-screen-sheet/SKILL.md) | Discovers routes and builds contact sheets at phone, tablet, and desktop sizes, flagging overflow and errors. | “Use `nelcota-screen-sheet` to capture the app’s routes and flag horizontal overflow.” |

## Contributing

Each skill lives in a `nelcota-` folder that matches the `name` in its `SKILL.md` frontmatter. Write a specific `description` so agents know when to load the skill. Keep supporting material in `references/` and verify runnable examples with the documented tool versions.

Write each `SKILL.md` and its references for the agent that uses the installed skill. The installation copies only the skill folder, so give commands relative to that folder or by the script's absolute path, and keep repository maintenance, such as the test suite, here.

The repository uses Node.js 26, TypeScript ESM (`.mts`), and Playwright Chromium. Run the same type check and test suite used by [GitHub Actions](.github/workflows/check.yml). Set `CHROMIUM_PATH` to use an existing Chromium executable.

```bash
npm ci
npx playwright install chromium
npm run check
```

The repository installs neither Oxlint nor Oxfmt, so CI checks the readability plugin only against a hand-built AST. Before updating the versions in [the Oxlint reference](nelcota-code-readability/references/oxlint.md), set `OXLINT_BIN` and `OXFMT_BIN` to the tools' `bin` scripts and run `node --test tests/code-readability.test.mts`. Those tests run the configuration through Oxlint and check that every `After` example is Oxfmt output.

## License

[MIT](LICENSE) © Nelcota

The [ASVS requirement index](nelcota-security-audit/references/asvs-5.0.0.csv) is adapted from OWASP ASVS 5.0.0 under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). See the [index attribution](nelcota-security-audit/references/asvs.md#index-attribution).

Nelcota Gridlines is derived from [pritamux/gridlines](https://github.com/pritamux/gridlines) by Pritam Paul. See the [original MIT notice](nelcota-gridlines/LICENSE).
