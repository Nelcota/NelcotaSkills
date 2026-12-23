# nelcota-rigor

Makes a coding agent follow a change to where it ends. Fixing the line the user
pointed at is the easy part; what gets missed is the other screen with the same
mistake, the key built in pieces that a search does not find, the saved record
with the old value, the button that never appeared. The skill turns that into
searches to run before editing, then asks for proof and for an honest report.

It is an [Agent Skill](https://agentskills.io): plain instructions, no scripts
and nothing to install.

## Install as a skill

```sh
npx skills add Nelcota/NelcotaSkills --skill nelcota-rigor
```

Once installed, the agent loads it on its own when it fixes a bug or changes how
something works: a wrong total, a new rate, a renamed field, a new option or
permission, data to delete or merge. To call it on purpose, ask in plain words
("fix this and check where else it happens") or type `/nelcota-rigor` in Claude
Code or `$nelcota-rigor` in Codex.

## On every task

To have it on every coding task anyway, add one line to the file your agent
reads at the start of each session. It then loads its instructions (about 130
lines) on every task that changes code, trivial ones included.

```md
Before any task that changes code, read and follow the nelcota-rigor skill.
```

| Agent | File |
|---|---|
| Claude Code | `CLAUDE.md` in the project, or `~/.claude/CLAUDE.md` for every project |
| Codex, Cursor, GitHub Copilot coding agent and others listed at [agents.md](https://agents.md) | `AGENTS.md` in the project |
| Gemini CLI | `AGENTS.md`, after setting `{ "context": { "fileName": "AGENTS.md" } }` in `.gemini/settings.json` |

## What it covers

- **Read first**: the repository's rules, the documents of the area, callers and
  existing helpers.
- **Follow the change**: what to search for when the change is a mistake, a name,
  a value, a new option, a deletion, a shared function or a bug that wrote data,
  and what to do with each place found.
- **Ask, assume or push back**: including when the user's own diagnosis would
  break something else, or when the cause is not in the code.
- **Only what that takes**: no tidying outside the change.
- **Proof**: see it fail, then pass, and the ways a test is made green without the
  code being right.
- **Report**: what changed, what else it reached, what was run, what was not, and
  what is for the user to decide.
- **Review**: the same questions asked of someone else's diff.

## References

- [references/verification.md](references/verification.md) — How strong each kind of check is, and which check fits which task
- [references/examples.md](references/examples.md) — Wrong and right cases for each kind of change
