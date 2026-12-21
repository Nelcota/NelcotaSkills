---
name: nelcota-forms
description: >-
  Audits and fixes web forms in a real browser the way people fill them: runs
  Chrome's own autofill with a test profile and sees which fields it misses,
  fills wrong or the page's script undoes, types and pastes into masked CPF,
  CEP, phone and card fields, checks the phone keyboard and iOS zoom, then
  submits for real (empty, with Enter, against a server that answers 500,
  twice in a row) with every request answered by the audit, to see whether
  errors are shown, tied to their field, focused, and whether typed data
  survives. Fixes with autocomplete tokens, inputmode, <form> and native
  validation. Use when the user asks to review, fix or harden a form, checkout,
  sign-up or address form, says autofill fills the wrong field, a mask breaks
  paste, the phone shows the wrong keyboard, errors are confusing, or data is
  lost after an error (in Portuguese: formulário, cadastro, checkout,
  preenchimento automático, máscara de CPF ou CEP). Not for visual redesigns
  or backend validation.
license: MIT
---

# Nelcota Forms

Pair with nelcota-focus for the keyboard path and nelcota-contrast for field
visibility and borders.

A form fails people in ways a screenshot never shows. The browser's autofill
leaves the phone empty because the field says "Celular" and nothing else. A CEP
field with `type="number"` throws away what autofill wrote. A CPF mask cut by
`maxlength` drops the last two digits of a pasted number. The server fails and
the page empties all ten fields without a word. None of this is visible until
someone fills the form with real data, on a real phone, on a bad day.

Nelcota Forms does exactly that in a Chromium. It asks Chrome's own autofill to
fill each form from a made-up Brazilian profile and reads back what the browser
took every field for. It types and pastes real values into masked fields. Then
it submits for real: empty, with Enter, with a server that answers 500 and with
a second press while the first is pending. Every write request the page makes
(POST, PUT, PATCH, DELETE, and CORS preflights) is held and answered by the
audit, service workers included, so the test data does not reach a server.

## What it checks

| Rule | What a person meets | Ref |
|---|---|---|
| `autofill-miss` | autofill leaves the field empty: the browser does not know what it asks | WCAG 1.3.5 |
| `autofill-wrong` | autofill writes the full name into "Nome", the phone into "CPF" | WCAG 1.3.5 |
| `autofill-mangled` | autofill writes the value and the page's script empties or garbles it | WCAG 1.3.5 |
| `bad-token` | `autocomplete="cep"`, `"off"` on an e-mail, `"name"` on "Sobrenome" | WCAG 1.3.5 |
| `mask-breaks` | typing or pasting a CPF, CEP, phone or card leaves digits out | UX |
| `number-type` | `type="number"` on a CEP or CPF: zeros and dashes are lost | HTML |
| `wrong-keyboard` | the phone opens the letter keyboard for an e-mail, phone or CEP | HTML |
| `no-label`, `placeholder-label` | no name, or a name that vanishes on the first keystroke | WCAG 3.3.2 |
| `no-enter` | Enter in a field does not submit | HTML |
| `error-silent` | an empty submit or a server error shows nothing | WCAG 3.3.1 |
| `error-unlinked` | a message shows next to a field, but a screen reader never reads it there | WCAG 1.3.1 |
| `lost-on-error` | the server fails and what was typed is gone | WCAG 3.3.7 |
| `double-submit` | a double click sends the order twice | UX |
| `autofill-guess` | filled right, but only because Chrome guessed from the label (warn) | WCAG 1.3.5 |
| `password-token` | password managers cannot tell sign-in from sign-up (warn) | WCAG 3.3.8 |
| `zoom-on-focus` | text under 16px: iOS zooms the page on focus (warn) | iOS |
| `error-no-focus` | after a failed submit, focus stays on the button (warn) | WCAG 3.3.1 |
| `early-error` | "E-mail inválido" on the first letter typed (warn) | UX |

How each one is measured, what it cannot see, and its known false positives:
[references/checks.md](references/checks.md).

## Requirements

For multiple audits of the same app, reuse one dedicated test profile and
its existing CDP port. Run one audit at a time. Use separate ports and
profiles for different accounts or trust boundaries.


- Node 22.18 or later (runs the `.ts` scripts directly), or Bun.
- A **full** Chromium: Chrome, Edge, Chromium or Playwright's `chromium`, found
  on its own or named with `--browser` or `CHROME_PATH`. Playwright's headless
  shell has no autofill: with only that, the run stops with exit 3. Pointed at
  it with `--browser`, everything runs except autofill, with a note.
- No dependencies to install.

When no full Chromium is found, ask the user before downloading one
(`npx playwright install chromium` downloads about 150 MB). If they say no,
review the markup by hand against [references/checks.md](references/checks.md)
and [references/native.md](references/native.md), and say plainly that nothing
was measured.

## The loop

Copy this checklist into the work and tick it as you go.

```
- [ ] 1. Baseline: audit, save the report, look at the screenshot
- [ ] 2. Read the findings worst first
- [ ] 3. Fix each finding at its cause, with the platform
- [ ] 4. Re-audit, then compare with the baseline
- [ ] 5. Deliver: "issue N → 0" and the before/after screenshots
```

### 1. Baseline

Run from the project folder, with the dev server URL or a file path:

```sh
node <skill>/scripts/forms.ts audit http://localhost:5173/checkout --out .forms/before --format text
```

It audits a desktop (1280x800) and a phone (390x844, touch, where the keyboard
and iOS zoom matter). A file path is served over local HTTP: autofill does not
run on `file://`. Each run writes `<out>/<viewport>.png`: the form as autofill
left it, every field outlined, pink where it has an issue, amber where it has
only a warning, with the id of its worst finding (`F3`) on a badge. Look at it
first: an empty field among filled ones is the finding.

Every form on the page is audited, the search box and the newsletter too. When
the user asked about one form, pass `--scope "#checkout"` (any selector that
holds it).

The submit checks click the real button and press Enter in a real field. Write
requests are held and answered by the audit (400 for the empty submit, 500 for
the filled one); reads go through. GET requests, WebSocket messages and
requests from cross-origin iframes are not held, so still point the audit at a
dev or test environment. Pass `--no-submit` to skip the submits.

### 2. Read the findings

Findings come sorted by severity (`issue`, then `warn`), then by rule. Each
names its elements (`els`, `n` in all), the `cause` (the label, the token, the
value autofill wrote and what the page kept), and the `fix`. A `note` is a check
that could not run, with why: a form that posts as a page load, test data the
page's own rules refused. Field reference: [references/output.md](references/output.md).

A finding you believe is wrong: check it in the markup and in the page first
(the cause quotes what was measured). If it truly is wrong, do not change the
page to silence it; leave it, and list it in the delivery under "not fixed,
why". The known false positives are listed per rule in checks.md.

### 3. Fix at the cause

Most fixes are attributes, not code:

| Finding | Fix |
|---|---|
| `autofill-*`, `bad-token` | the `autocomplete` token the cause names: `name`, `email`, `tel-national` (or `tel` when the field takes `+55`), `postal-code`, `address-line1`, `address-line2`, `address-level3` (bairro), `address-level2` (cidade), `address-level1` (UF) |
| `wrong-keyboard`, `number-type` | `type="email"`, `type="tel"`, or `type="text" inputmode="numeric"` for CEP, CPF, CNPJ, card |
| `mask-breaks`, `autofill-mangled` | format from the digits of the whole value on `input`; drop `+55` before the 11 national digits; no `maxlength` shorter than the formatted value |
| `no-label`, `placeholder-label` | a visible `<label for>` |
| `no-enter` | the fields in a `<form>` with a `<button type="submit">`; handle `submit`, not `click` |
| `error-silent`, `error-no-focus` | `required`, `type` and `pattern`, which the browser checks, shows and focuses; or messages with focus on the first invalid field |
| `error-unlinked` | `aria-describedby` from the field to its message, `aria-invalid="true"` while it shows |
| `lost-on-error`, `double-submit` | reset only after success; a `pending` flag and `aria-disabled` on the button while the request runs; a `role="alert"` message on failure |

Rules that keep a fix right, in full in [references/native.md](references/native.md):

- One source of truth per value: the mask, the framework's state and autofill
  must agree. In React or Vue, a mask that writes `event.target.value` must
  also set state, or the submit sends the old value; format inside the
  `onChange` / `v-model` handler instead.
- Keep the browser's validation unless the design truly needs custom messages;
  when it does, use `novalidate` and do all of it (text, `aria-describedby`,
  `aria-invalid`, focus), not half.
- Brazil has no autocomplete token for CPF, CNPJ or the house number: label them
  plainly ("CPF", "Número") right where they belong, and do not invent tokens.
- Changing a shared input component changes every form that uses it: say so to
  the user first.

### 4. Re-audit and compare

```sh
node <skill>/scripts/forms.ts audit http://localhost:5173/checkout --out .forms/after --format text
node <skill>/scripts/forms.ts compare .forms/before .forms/after
```

`compare` prints `desktop: issue 14 → 0 · warn 3 → 0` per run and lists any
finding the fix created; it exits 1 on a new finding and 3 if a run failed,
was omitted or changed dimensions. Keep `--scope` and `--no-submit` the same
for both runs. Recreate a baseline from an older version that lacks these settings.
A run that reports `error` measured nothing, so its zero is not a pass, and a
`note` means part of it was not measured.

Stop when no `issue` is left. Fix a warning when the fix is an attribute or a
font size; otherwise list it for the user. If the same finding survives two
attempts, stop and show it to the user rather than stacking workarounds.

### 5. Deliver

A short message: the line from `compare`, one sentence per finding on what
changed and where, and the before and after screenshots. One line on what was
not checked (the notes, a step of the form behind a login, a payment iframe),
and any finding left on purpose, with why. Then delete `.forms/` or add it to
`.gitignore`.

## What it cannot reach

A standalone search box outside a form with no submit control may be a live
filter. Its markup is checked and the report notes the skipped submission.
Test any custom search action separately.

- Each check reloads the URL. A step of a single-page app that has no URL of
  its own (step 2 of a wizard) cannot be audited; audit what is reachable and
  review the rest by hand.
- Fields inside a shadow root (web components) or an iframe (payment providers)
  are not seen.

## Logged-in apps

Chrome 136 and later accept remote debugging only on a separate profile. Start
one, sign in there yourself, then attach:

```powershell
& "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:LOCALAPPDATA\nelcota-chrome"
```

```sh
# macOS: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222 --user-data-dir="$HOME/.nelcota-chrome"
node <skill>/scripts/forms.ts audit --cdp http://127.0.0.1:9222 --tab checkout --format text
```

The audit opens a new tab in that profile (signed in like the user), at the URL
given or at the URL of the tab `--tab` names, and closes it at the end: the
user's own tabs are not touched. The test profile is passed to autofill for
each fill and not saved, but Chrome may offer to save the address the submits
sent: tell the user to decline it. Never type the user's password: ask them to
sign in.

## In CI

`--fail-on issue` exits 1 when any issue is found (`warn` counts warnings too).
Exit 2 is a usage error and 3 a browser or page error, so a broken run never
passes as clean. Default output is compact JSON, for tools and CI; `--format text`
reads better for a person or an agent.

## Files

- `scripts/forms.ts`: the CLI. Run it; do not read it to use it.
- `scripts/probe/`: what runs in the page, and `kinds.ts`, which reads a label
  into what it asks for. Read only to debug a measurement.
- `scripts/cli/`: autofill, typing, submits, the guard that answers requests,
  the report and compare.
- `examples/broken.html`: a delivery form with the usual failures planted;
  `examples/fixed.html` is the same form fixed, and audits clean.
