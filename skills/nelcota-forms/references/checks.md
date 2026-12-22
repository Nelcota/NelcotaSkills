# How each check is measured

Everything runs in a real Chromium, with animations frozen at their end. Keys,
clicks and inserted text are sent as real input events over the DevTools
protocol, so the page's own handlers run as they would for a person.

## What a field is

Every `input`, `select` and `textarea` a person types into or picks from:
buttons, hidden inputs, checkboxes, radios, files, ranges and colors are left
out, and so are disabled fields (on their own or inside a disabled
`<fieldset>`) and read-only ones (a city the page fills from the CEP). Fields in
a `<form>` belong to it; fields outside any form are grouped by the nearest
block that holds a button, so a header search box and the main card are two
groups.

A field is **shown** when it is drawn, at least 3px each way, inside the page,
and not under `aria-hidden="true"` or `inert`. Hidden fields (honeypots, steps
not shown) are left out of every check.

## What a field asks for

Each field's accessible name is computed the way browsers do
(`aria-labelledby`, `aria-label`, `<label>`, `title`, then the placeholder as a
last resort); an image in a label counts by its `alt`, hidden text does not.
The name, then the `name` and `id` attributes, then the placeholder are read
for what the field asks: "Celular" is a phone, "CEP" a postal code, "Número do
cartão" a card number before it is a house number. The patterns cover
Portuguese and English, with or without accents and required marks, notes in
parentheses dropped, and camelCase or snake_case names split.

Some labels read on their own are decided by the form:

- A bare "Nome" is the first name when the form asks for "Sobrenome", and the
  full name otherwise.
- An expiry, a security code or a cardholder are card fields only in a form
  with a card number (or with both an expiry and a code): "Data de validade do
  cupom" is not a card's.
- A bare "Número" next to an expiry and a code, with no street, is the card
  number.

A label that clearly asks for something no profile holds ("Nome da mãe", "País
de nascimento", "Cartão SUS", "Código do país", "Site") has no kind, and its `name` or `id` is not read
instead. A label that takes either of two things ("E-mail ou telefone",
"Usuário ou e-mail") has no kind either, unless both are typed the same way
("CPF ou CNPJ" keeps the numeric keyboard). A field with no kind is checked
only for its name, the iOS font size, and what happens to it on submit.

## Autofill

`Autofill.trigger` asks Chrome to fill the form from a test profile (Maria
Aparecida dos Santos, Avenida Paulista 1000, Apto 52, Bela Vista, São Paulo,
SP, 01310-100, +55 11 98765-4321). Chrome reads the form with the same
heuristics it uses for real people and reports, per field, the type it took the
field for and whether that came from the `autocomplete` attribute or from its
own guess. The profile is passed for that fill only and never saved.

Only forms with at least three shown address fields are filled: Chrome itself
does not fill a sign-in or a newsletter form from an address, and that is not a
fault of the page.

- `autofill-miss`: the label asks for something a profile holds and Chrome took
  the field for nothing. When Chrome does not take the form as an address form
  at all, every such field without its token is a miss.
- `autofill-wrong`: Chrome took the field for something else. A "Nome" next to
  "Sobrenome" filled with the full name, or a CPF filled with the phone.
- `autofill-guess` (warn): right, but from the label, not a token. Other
  browsers, password managers and a reworded label may not guess the same.
  One finding lists every such field with its token.
- `autofill-mangled`: 400 ms after the fill, the field holds nothing, or (for
  values made of digits, on a page in Portuguese) other digits than Chrome
  wrote. A phone kept as the 11 national digits of `+55 11 98765-4321` is fine.

Brazilian forms ask for the street and the number apart: Chrome fills
"Endereço" as the street name and "Número" as the house number. There is no
token for the house number, so it is never `autofill-guess`.

Card forms are not autofilled: card autofill needs a secure origin and
Chrome's own card storage. Card fields still get the markup, keyboard and mask
checks.

## Markup

- `bad-token`: the `autocomplete` field name (its last token, after `section-*`,
  `shipping`, `billing`) is not in the HTML list; or it is `off` on personal
  data (`off` on card fields and one-time codes is accepted: payment rules ask
  for it); or it is a real token for something else than the label asks. The
  split tokens (`bday-day`, `cc-exp-month`, `cc-given-name`) are accepted.
- `wrong-keyboard`: an e-mail without `type="email"` or `inputmode="email"`, a
  phone without `type="tel"`, `inputmode="tel"` or `inputmode="numeric"`, or
  digits (CEP, CPF, CNPJ, card, code) without `inputmode="numeric"` (or `tel`).
- `number-type`: `type="number"` on any value made of digits that is not a
  quantity.
- `no-label`, `placeholder-label`: from the name computation above.
- `password-token` (warn): a password without `current-password`,
  `new-password` or `one-time-code`.
- `zoom-on-focus` (warn): on the phone run only, a field whose computed font
  size is under 16px. iOS Safari zooms into it on focus and leaves the page
  zoomed. A page whose viewport has `maximum-scale=1` is not zoomed, and gets no
  warning.

## Typing

On a fresh page:

- `early-error` (warn): in each e-mail, phone, CEP, CPF, CNPJ and card field,
  the audit types one character and waits 500 ms (longer than a usual
  debounce). New text the form shows for that field, or `aria-invalid="true"`
  on it, is an error shown before the person could finish.
- `mask-breaks`: in each field whose value is digits, the audit inserts the
  formatted value at once (`123.456.789-09`, as a paste or an IME commit does),
  then types the bare digits one key at a time. Both must end with the same
  digits. A page that is not in Portuguese (its `lang`) is typed a phone and a
  postal code of the US shape. The cause shows what was left and, when it
  explains it, the `maxlength`.

## Submits

The page's write requests are held 700 ms and answered by the audit (see
"What reaches a server" below). A submit nobody stopped would leave the page: a
listener that runs after the page's own handlers counts it and stops it. Each
check starts from a freshly loaded page.

Only the form's own text counts as its answer: text inside the form, in a live
region (`role="alert"`, `role="status"`, `aria-live`, `output`), in a dialog,
or in an element a field points at with `aria-describedby` or
`aria-errormessage`. A clock, a carousel or a chat widget elsewhere is not the
form's answer.

**Empty.** Focus goes to the first shown text field, then the submit button is
clicked (or Enter pressed when there is none), and any request gets a 400.

- If the browser's own validation stopped it (`invalid` events), it passes:
  Chrome shows the message and focuses the field.
- A form with no script that would post as a page load gets a note: its answer
  is a new page from the server, which this audit does not judge.
- `error-silent`: none of the form's text changed, and no `aria-invalid`.
- `error-unlinked`: a new text that belongs to a field (it points at it, or it
  is the nearest control within 160px, checkboxes included) but that the field
  does not name: not in its label, nor in what its `aria-describedby`,
  `aria-errormessage` or `aria-labelledby` point at.
- `error-no-focus` (warn): errors show and focus is neither on a field with an
  error nor on an element holding a message (an error summary).

**Filled, against a failing server.** The form is filled by autofill, the rest
with test values (a valid CPF, a date, `Teste`), required checkboxes checked
and selects set. Then Enter in the first text field and, 120 ms later, a click
on the submit button; every request gets a 500.

A request counts as the form's when it carries a value typed into it (in its
URL or body). Analytics sent on the same click do not, and beacons
(`sendBeacon`) never count.

- `no-enter`: Enter caused no submit, no request and no validation within
  120 ms. The cause says why: no `<form>`, no submit button, or a key handler
  that stops it.
- `double-submit`: the form's request went out twice to the same method and
  path.
- `lost-on-error`: a shown field that held a value before is empty after the
  answer. Password fields may be cleared.
- `error-silent`: none of the form's text changed after the 500.

The filled check is skipped, with a note, when the form posts as a page load,
when the browser's own validation refuses the test data, or when no request of
the form goes out.

## What reaches a server

Held and answered by the audit: every POST, PUT, PATCH and DELETE of the page,
`fetch`, XHR and form posts alike, and CORS preflights; the answers carry CORS
headers, so an API on another origin sees a 500, not a network error. Service
workers are bypassed while the audit runs, so a worker cannot send a write
past it. Held requests still pending when the audit ends are answered, not
released.

Not held: GET requests (a search form, `fetch('/subscribe?email=…')`),
WebSocket messages, and requests from cross-origin iframes. Point the audit at
a dev or test environment.

## Known false positives

- `error-unlinked`: a text of the form that changes on submit for another
  reason, near a field (a character counter, "Enviando…" next to the button
  when the button sits by a field).
- `no-enter`: a form whose Enter handler waits more than 120 ms (async
  validation) before it sends.
- `error-silent`: a page that takes longer than about a second after the
  answer to show its message.
- `autofill-mangled`: a CEP lookup that rewrites the street or the city more
  than 400 ms after the fill, with a different value.
- `mask-breaks`: a field meant for a shorter number of the same kind (a
  CEP split in two fields, for example). An explicit "Telefone fixo" label
  selects a ten-digit sample. A short maxlength alone does not.

## Limits

- Fields inside an iframe (payment providers) or a closed shadow root are not
  seen. Web components with an open one are read.
- Each check reloads the URL: a step of a single-page app with no URL of its
  own cannot be reached. Point the audit at each step that has one.
