import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

type SearchFieldProps = {
  value: string
  onChange: (value: string) => void
  onBlur: () => void
}

export const SearchField = ({ value, onChange, onBlur }: SearchFieldProps) => {
  return (
    <label className="relative block w-full shrink-0 cursor-text sm:w-80">
      <span className="sr-only">{t('catalog.searchLabel')}</span>

      <Icon
        name="search"
        className="pointer-events-none absolute top-1/2 left-4 size-4.5 -translate-y-1/2 text-text-muted"
      />

      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder={t('catalog.searchPlaceholder')}
        autoComplete="off"
        spellCheck={false}
        className="h-button w-full rounded-field border border-field-edge bg-surface pr-4 pl-11 text-label text-text transition-colors placeholder:text-text-muted hover:border-text-muted focus-visible:border-mint focus-visible:outline-none"
      />
    </label>
  )
}
