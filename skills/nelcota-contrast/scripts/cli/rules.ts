// The checks, the WCAG criterion each answers to, and the fix that goes with it.

export type RuleName = 'text' | 'text-shadow' | 'text-on-image' | 'field-text' | 'placeholder' | 'icon' | 'field-edge' | 'picture' | 'print'

export type Severity = 'issue' | 'warn'

type Rule = { wcag: string; order: number; fix: string }

export const isRule = (value: unknown): value is RuleName => typeof value === 'string' && Object.hasOwn(rules, value)

export const rules: Record<RuleName, Rule> = {
  text: { wcag: '1.4.3', order: 1, fix: 'Change it where it is defined (the token, or the rule in cause), never with a one-off color on the element' },
  'text-shadow': { wcag: '1.4.3', order: 2, fix: 'The text shadow contributes to uneven contrast. Choose a text color that passes against the backdrop without the shadow, then measure again.' },
  'text-on-image': { wcag: '1.4.3', order: 2, fix: 'Darken or lighten the image under the text with a gradient scrim or a solid backdrop; a text-shadow alone does not lift the worst parts' },
  'field-text': { wcag: '1.4.3', order: 3, fix: 'The value of a field is text: give it the body text color' },
  placeholder: { wcag: '1.4.3', order: 4, fix: 'Style ::placeholder with a color that passes, and keep a visible label: a placeholder is a hint, not a label' },
  icon: { wcag: '1.4.11', order: 5, fix: 'An icon-only control is read by its picture: give the icon (fill, stroke or currentColor) 3:1 against what is behind it' },
  'field-edge': { wcag: '1.4.11', order: 6, fix: 'Give the field a border at 3:1 against the page, or a fill at 3:1; one of the two is enough' },
  picture: { wcag: '1.4.11', order: 7, fix: 'Give it colors that follow the theme: currentColor in an inline <svg>, a second file through <picture> or the theme class, or a light plate behind it. A QR code or barcode always needs the light plate, with a margin around it, or it does not scan' },
  print: { wcag: '1.4.3', order: 8, fix: 'Paper is white and browsers leave backgrounds out of a print: keep the dark theme inside @media screen, or set the light colors back in @media print. Keep a badge or header that needs its fill with print-color-adjust: exact' },
}
