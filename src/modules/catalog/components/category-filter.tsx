import { t } from '#shared/i18n'

import type { CategoryCount } from '../catalog.types'

type CategoryFilterProps = {
  categories: readonly CategoryCount[]
  /** How many skills match before a category is picked. */
  total: number
  selected: string | null
  onSelect: (category: string | null) => void
}

type CategoryButtonProps = {
  label: string
  count: number
  isSelected: boolean
  onClick: () => void
}

/** With a single category every filter would show the same skills. */
const MIN_CATEGORIES = 2

const CategoryButton = ({ label, count, isSelected, onClick }: CategoryButtonProps) => {
  const tone = isSelected
    ? 'border-mint-edge bg-mint-tint text-mint'
    : 'border-border-strong text-text-muted hover:bg-surface hover:text-text'

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onClick}
      className={`inline-flex h-button press items-center gap-2 rounded-pill border px-3.5 text-label ${tone}`}
    >
      {label}

      <span className="text-note tabular-nums">{count}</span>
    </button>
  )
}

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
      className="flex min-w-0 flex-wrap gap-2"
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
