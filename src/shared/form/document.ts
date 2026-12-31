export { maskDocument, readDocument } from '#contract'

export const digitsOf = (text: string) => text.replaceAll(/\D/g, '')
