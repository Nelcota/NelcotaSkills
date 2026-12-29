// A value written into code the page runs. JSON leaves <, > and the two Unicode line separators as they are, and
// each can end a script or a line where code is built from text: they go escaped, and read back as the same value.

const LOOSE = /[<>\u2028\u2029]/g

export const literal = (value: string) => JSON.stringify(value).replace(LOOSE, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`)
