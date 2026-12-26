/** The author's prefix, which says nothing in a list where every skill carries it. */
const PREFIX = 'nelcota-'

/** The part of a skill's name that tells it apart, for spots too narrow for the whole name. */
export const shortName = (name: string) => {
  if (!name.startsWith(PREFIX) || name.length === PREFIX.length) return name

  return name.slice(PREFIX.length)
}
