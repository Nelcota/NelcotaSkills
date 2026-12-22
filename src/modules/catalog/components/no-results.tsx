import { t } from '#shared/i18n'

type NoResultsProps = {
  query: string
  category: string | null
  onClear: () => void
}

const describeSearch = (query: string, category: string | null) => {
  if (category === null) return t('catalog.noResultsTitle', { query })

  return t('catalog.noResultsInCategory', { query, category })
}

export const NoResults = ({ query, category, onClear }: NoResultsProps) => {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-border-strong px-6 py-16 text-center">
      <p className="max-w-full text-subtitle wrap-anywhere text-text">
        {describeSearch(query, category)}
      </p>

      <p className="mt-2 text-body text-text-muted">{t('catalog.noResultsHint')}</p>

      <button
        type="button"
        onClick={onClear}
        className="mt-8 inline-flex h-button press items-center rounded-button border border-border-strong px-3.5 text-button text-text hover:bg-surface"
      >
        {t('catalog.clearSearch')}
      </button>
    </div>
  )
}
