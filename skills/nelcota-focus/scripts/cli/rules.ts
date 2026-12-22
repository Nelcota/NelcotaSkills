// Every rule the audit reports: how bad it is, the WCAG criterion, and the fix, native platform first.

export type Rule =
  | 'no-ring'
  | 'hidden-focus'
  | 'obscured'
  | 'sideways'
  | 'clipped-ring'
  | 'order'
  | 'positive-tabindex'
  | 'unreachable'
  | 'no-key-action'
  | 'no-name'
  | 'stuck'
  | 'trap'
  | 'no-keyboard-open'
  | 'no-focus-in'
  | 'trap-leak'
  | 'no-escape'
  | 'focus-lost'
  | 'removal-lost'
  | 'no-arrows'
  | 'handmade-modal'

export type Severity = 'issue' | 'warn'

// wcag is null for a rule that comes from the ARIA Authoring Practices (APG): the behavior people expect of the
// widget, which WCAG does not require.
type RuleInfo = { sev: Severity; wcag: string | null; fix: string }

export const RULES: Record<Rule, RuleInfo> = {
  'no-ring': { sev: 'issue', wcag: '2.4.7', fix: 'Draw the ring on :focus-visible with outline and outline-offset; remove the rule that takes it away.' },
  'hidden-focus': { sev: 'issue', wcag: '2.4.7', fix: 'Take closed content out of the tab order: inert on the closed panel, hidden, or a closed popover or dialog.' },
  obscured: { sev: 'issue', wcag: '2.4.11', fix: 'Reserve the bar height: scroll-padding-top or scroll-padding-bottom on html so focus scrolls clear of it, and padding-bottom on the page under a bottom bar so the end can.' },
  sideways: { sev: 'warn', wcag: '1.4.10', fix: 'Let the wide content fit: min-width: 0 on the grid or flex child that grew, flex-wrap, or overflow-x: auto on the row itself, so focus never scrolls the page sideways.' },
  'clipped-ring': { sev: 'warn', wcag: '2.4.7', fix: 'Keep the focus ring inside the clipping ancestor. Use an inset shadow or negative outline-offset, add padding, or remove the overflow clip.' },
  order: { sev: 'warn', wcag: '2.4.3', fix: 'Put the elements in the DOM in the order they are seen; reading-flow on the container is a Chromium-only extra, not the fix.' },
  'positive-tabindex': { sev: 'issue', wcag: '2.4.3', fix: 'Remove tabindex above 0 and fix the DOM order instead.' },
  unreachable: { sev: 'issue', wcag: '2.1.1', fix: 'Use <button type="button"> for an action or <a href> for navigation instead of a clickable div or span.' },
  'no-key-action': { sev: 'issue', wcag: '2.1.1', fix: 'Use <button type="button">, which answers Enter and Space by itself; tabindex and role only make a div focusable and named.' },
  'no-name': { sev: 'issue', wcag: '4.1.2', fix: 'Give it a name: visible text, aria-label on an icon-only button, a <label> for a field.' },
  stuck: { sev: 'issue', wcag: '2.1.2', fix: 'Remove the keydown handler that swallows Tab; never call preventDefault on Tab outside a modal.' },
  trap: { sev: 'issue', wcag: '2.1.2', fix: 'Remove the hand-made focus trap; a modal is a <dialog> opened with showModal(), which contains focus by itself.' },
  'no-keyboard-open': { sev: 'issue', wcag: '2.1.1', fix: 'Make the opener a <button> with command and commandfor (or popovertarget): Enter and Space open it natively.' },
  'no-focus-in': { sev: 'issue', wcag: '2.4.3', fix: 'Open a modal with showModal() (command="show-modal"), which moves focus in; give a menu popover autofocus on its first item.' },
  'trap-leak': { sev: 'issue', wcag: '2.4.3', fix: 'Use <dialog> with showModal(): the page behind becomes inert natively. Delete hand-made traps and inert toggling.' },
  'no-escape': { sev: 'issue', wcag: null, fix: 'A modal <dialog> and popover="auto" close on Esc natively; closedby="any" adds click outside.' },
  'focus-lost': { sev: 'issue', wcag: '2.4.3', fix: 'Native dialogs and popovers return focus to their invoker; a hand-made one must call trigger.focus() when it closes.' },
  'removal-lost': { sev: 'issue', wcag: '2.4.3', fix: 'After removing an item, focus the same control on the next one, else on the previous one, else the heading or empty message (tabindex="-1"); redraw only that item, not the whole list.' },
  'no-arrows': { sev: 'warn', wcag: null, fix: 'focusgroup="menu" on the menu, with a roving-tabindex fallback loaded only when !("focusGroup" in HTMLElement.prototype).' },
  'handmade-modal': { sev: 'warn', wcag: null, fix: 'Replace the hand-made overlay by <dialog> opened with command="show-modal": inert page, Esc, focus in and back come native.' },
}

// The order the report lists rules in, worst kind of failure first.
export const RULE_ORDER = Object.keys(RULES)

export const isRule = (value: unknown): value is Rule => typeof value === 'string' && Object.hasOwn(RULES, value)
