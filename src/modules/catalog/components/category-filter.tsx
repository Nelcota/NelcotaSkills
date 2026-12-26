import { t } from '#shared/i18n'

import type { CategoryCount } from '../catalog.types'

type CategoryFilterProps = {
  categories: readonly CategoryCount[]
  /** How many skills match before a category is picked. */
  total: number
  selected: string | null
  onSelect: (category: string | null) => void
}

/** With a single category every filter would show the same skills. */
const MIN_CATEGORIES = 2

type CategoryButtonProps = {
  label: string
  count: number
  isSelected: boolean
  onClick: () => void
}

const CategoryButton = ({ label, count, isSelected, onClick }: CategoryButtonProps) => {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onClick}
      className="tab-notch"
    >
      {label}

      <span className="text-text-muted tabular-nums">{count}</span>
    </button>
  )
}

/** The categories as tabs over the catalog. The chosen one flows into the list under it. */
export const CategoryFilter = ({
  categories,
  total,
  selected,
  onSelect,
}: CategoryFilterProps) => {
  if (categories.length < MIN_CATEGORIES) return null

  return (
    <fieldset
      aria-label={t('catalog.categoriesLabel')}
      className="tab-row min-w-0"
    >
      <CategoryButton
        label={t('catalog.allCategories')}
        count={total}
        isSelected={selected === null}
        onClick={() => onSelect(null)}
      />

      {categories.map(({ category, count }) => (
        <CategoryButton
          key={category}
          label={category}
          count={count}
          isSelected={selected === category}
          onClick={() => onSelect(category)}
        />
      ))}
    </fieldset>
  )
}
