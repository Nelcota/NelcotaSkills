/** The skills under each category, in the order the categories first appear. */
export const groupByCategory = <Item extends { category: string | null }>(
  skills: readonly Item[],
) => {
  const groups = new Map<string, Item[]>()

  for (const skill of skills) {
    const category = skill.category ?? ''

    groups.set(category, [...(groups.get(category) ?? []), skill])
  }

  return [...groups].map(([category, items]) => ({ category, items }))
}
