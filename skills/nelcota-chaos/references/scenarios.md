# Scenarios

Each scenario changes one thing and measures. The baseline loads the page
cold, with no HTTP cache, as a first visit does. `strings`, `i18n`, `density`
and `zoom` then change that same page and undo every change after measuring,
so they need no load of their own; `overlays` and `double-click` start from
it too. `jumps` and each network scenario load the page again, cold, and so does any
scenario after one that left the page changed. Runs execute in that order
and the report lists them in catalog order. Pick
them with `--scenarios`, by group (`content`, `network`, `a11y`,
`interaction`, `viewport`) or by name, comma separated. `baseline` always runs first: the `empty` and
`error` checks compare with what it saw, and a group found only under chaos
is marked `new`.

Content is seeded (`--seed`, default 1): the same seed puts the same names in
the same places, so a re-audit with `--against` is comparable.

## Contents

- [baseline](#baseline)
- [content](#content): strings, i18n, media, density
- [network](#network): empty, empty-fields, slow, error, offline, double-click
- [a11y](#a11y): zoom, overlays
- [interaction](#interaction): jumps
- [When a scenario is skipped](#when-a-scenario-is-skipped)

## baseline

The page as it is, with its own data. Checks layout, broken images, text
contrast, target size on touch widths (under 768px) and layout shift. Its
groups are the bugs that are there before any chaos.

## content

Content scenarios change the DOM after the page loads, never the source.

| Scenario | What changes | Checks |
|---|---|---|
| `strings` | Text in data positions (table cells, list items, user, author, customer fields) is replaced by the worst case of its kind: a 60-character email with no break point, `$999,999,999.99` in the page's own currency format, a long number, a long URL, a 64-character token, names like `Wolfeschlegelsteinhausenbergerdorff Hubert Blaine` | layout |
| `i18n` | Every visible label, button value and placeholder gets accented letters and at least 40% more length in real long words (`Kontoeinstellungen`), as German and Finnish interfaces have | layout |
| `media` | Every image request fails | layout, broken images |
| `density` | The last item of each repeated list (up to 4 lists) is cloned until the list has 40 items | layout |

Labels on navigation and buttons are only changed by `i18n`; `strings` keeps
them, so a broken button under `strings` is a data problem, under `i18n` a
translation one.

## network

Network scenarios intercept the page's fetch and XHR calls through the
Chrome DevTools Protocol. Documents, scripts, styles and fonts pass through.

| Scenario | What changes | Checks |
|---|---|---|
| `empty` | JSON responses: arrays of records become `[]`, counts (`total`, `count`) become 0, `hasMore` false, cursors null | layout, empty states |
| `empty-fields` | JSON responses: text fields become `""` or `null` (seeded); ids, types, status, dates, URLs and currencies are kept so the page still routes | layout, raw values, images |
| `slow` | Every data request waits 2.5s | layout, layout shift while it loads |
| `error` | Every data request answers HTTP 500 with a JSON error body; measured 3s later | layout, error states, endless loading |
| `offline` | Every data request fails as `net::ERR_INTERNET_DISCONNECTED`; measured 3s later | layout, error states, endless loading |
| `double-click` | Each `clicks` selector from the config is double clicked (two clicks 60ms apart) while the guard counts the writes it sends to each endpoint | double submit |

The write guard is on in every scenario: POST, PUT, PATCH and DELETE, and a
GraphQL POST with anything but queries and their fragments, are answered
`200 {}` after 300ms without reaching the server, from the page and from
every frame in it, cross-site frames included. Every document also gets a
`WebSocket.prototype.send` that drops the message: the socket opens and
receives, but nothing the page sends leaves it. A GET with a side effect, a
socket inside a worker, WebRTC and WebTransport are not guarded.
`double-click` needs the guard to count, so it is skipped under
`--allow-writes`.

In `error`, `offline` and `media`, `console.error` lines are expected and
not reported; uncaught exceptions still are.

## a11y

| Scenario | What changes | Checks |
|---|---|---|
| `zoom` | The root font size goes to 200%, and text set in px (which would not follow) is doubled too: WCAG 1.4.4 asks text to resize to 200% without loss of content | layout |
| `overlays` | Each menu, popover, listbox and disclosure (up to 6: `overlays` from the config first, then any `button[aria-haspopup]`, `[role="button"][aria-haspopup]`, `button[popovertarget]`, `details > summary` and `button[aria-expanded="false"][aria-controls]`) is clicked open, checked, its scroll container scrolled and checked again, then closed with Escape | layout, popups cut by an overflow container or off screen |

A trigger that navigates to another page stops the `overlays` run: it is a
link, not a popup.

## interaction

`jumps` uses the page as a person does and follows every element frame by
frame. Something that moves is reported only when the audit finds what pushed
it, and only when nobody asked for it: a panel that opens under its button is
fine, the button beside it stepping aside is not.

| Step | What happens | What may not move |
|---|---|---|
| load | Data answers 300ms late and pictures 900ms late, watched from the first paint | what is already on the screen, by 8px or more |
| numbers | Text that changed on its own in a second (a countdown) gets other digits of the same count; an amount between two buttons gets `9`, `10` and `11` | what stands beside the number |
| hover | The real pointer rests on up to 6 elements that have a `:hover` rule which changes size, border, spacing or weight (768px wide or more) | anything |
| fields | Up to 4 fields get `1` and lose the focus | the controls below, by 8px or more |
| press | The form is filled with plausible values, then up to 8 kinds of button are clicked, submit buttons last | the neighbours of the button, content that goes away and comes back, the page behind a dialog |

Links are not pressed, nor a button that says it signs out. A press that
leaves the page, or a layer that Escape does not close, reloads it (4 times
at most). Writes get the guard's answer, so the scenario is skipped under
`--allow-writes`; the errors that empty answer causes are not reported.

## When a scenario is skipped

A scenario that had nothing to break is listed as `skipped` with the reason,
never as a pass:

- `empty` and `empty-fields`: no JSON response to rewrite (the data came with
  the HTML, or through a WebSocket).
- `slow`, `error` and `offline`: the page made no fetch or XHR call.
- `media`: the page loaded no image.
- `strings`, `i18n`, `density`, `zoom`: nothing on the page to change.
- `overlays`: no trigger found. Name them in `overlays` in the config.
- `double-click`: no `clicks` in the config.
- `jumps`: `--allow-writes`, since it presses buttons.
- `empty`, `error` and `offline` when the baseline of that page and viewport failed.
