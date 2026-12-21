# nelcota-docs-first

A habit for coding agents: before writing code by hand, find out whether the
language, the runtime, the framework or a package the project already has does
the job, and read that API's documentation for the **installed** version
instead of writing it from memory. The result is less home-made code to
maintain and no calls to options that were renamed or deprecated.

It is an [Agent Skill](https://agentskills.io): plain instructions, no scripts
and nothing to install.

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-docs-first
```

Once installed, the agent loads it on its own before writing a utility
(debounce, retry, formatting, validation, parsing), before calling a
dependency's API, after an upgrade, or when you ask it to stop reinventing
things. To call it on purpose, ask in plain words ("check the docs before you
write this") or type `/nelcota-docs-first` in Claude Code or
`$nelcota-docs-first` in Codex.

## On every task

To have it on every coding task anyway, add one line to the file your agent
reads at the start of each session:

```md
Before writing code, read and follow the nelcota-docs-first skill.
```

| Agent | File |
|---|---|
| Claude Code | `CLAUDE.md` in the project, or `~/.claude/CLAUDE.md` for every project |
| Codex, Cursor, GitHub Copilot coding agent and others listed at [agents.md](https://agents.md) | `AGENTS.md` in the project |
| Gemini CLI | `AGENTS.md`, after setting `{ "context": { "fileName": "AGENTS.md" } }` in `.gemini/settings.json` |

## What it covers

- **Inventory**: the lockfile versions, the runtime and the build targets.
- **Who already solves it**: built-ins first, then the framework, the installed
  packages and the repository's helpers; a new dependency only with the user's
  yes.
- **Version-matched docs**: shipped types and changelogs, versioned docs and
  `llms.txt`, migration guides, the source at the tag.
- **Writing with the API**: option names from the types, the pattern the docs
  recommend, no wrappers for their own sake, no deprecated calls.
- **When hand code is right**, and how to say why.
- **Report**: the docs read, what replaced hand code, what was still written by
  hand.

It pairs with the nelcota-rigor skill, which covers the
rest of a code change: scope, proof and the final report.

## References

- [references/sources.md](references/sources.md) — Where to find installed versions and matching docs, by ecosystem, and common reinventions
- [references/examples.md](references/examples.md) — A wrong and a right case for every step
