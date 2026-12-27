import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

type SearchFieldProps = {
  value: string
  onChange: (value: string) => void
  onBlur: () => void
}

export const SearchField = ({ value, onChange, onBlur }: SearchFieldProps) => {
  return (
    <label className="relative block w-full cursor-text lg:w-88">
      <span className="sr-only">{t('catalog.searchLabel')}</span>

      <Icon
        name="search"
        className="pointer-events-none absolute top-1/2 left-4.5 size-5 -translate-y-1/2 text-text-muted"
      />

      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={t('catalog.searchPlaceholder')}
        autoComplete="off"
        spellCheck={false}
        className="h-12 w-full rounded-pill border border-field-edge bg-card pr-5 pl-13 text-body text-text transition-colors placeholder:text-text-muted hover:border-text-muted focus-visible:border-mint focus-visible:outline-none"
      />
    </label>
  )
}
