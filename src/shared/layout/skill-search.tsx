import { useLocation, useNavigate } from '@tanstack/react-router'
import { type ChangeEvent, type SubmitEvent, useEffect, useRef } from 'react'

import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

type SkillSearchProps = {
  /** Enter was pressed: a phone closes the menu to show what was found. */
  onDone: () => void
}

/** Looks for a skill from any page of the customer's area. The address keeps what was typed. */
export const SkillSearch = ({ onDone }: SkillSearchProps) => {
  const ref = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const query = useLocation({ select: ({ search }) => search.busca ?? '' })

  // The field leads while the person types, and follows the address when it changes elsewhere: Back,
  // a reload, or a link that clears the search.
  useEffect(() => {
    const field = ref.current

    if (field === null || field.value.trimStart() === query) return

    if (query === '' || document.activeElement !== field) field.value = query
  }, [query])

  const find = async ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
    const busca = currentTarget.value.trimStart()

    await navigate({
      to: '/minhas-skills',
      search: busca === '' ? {} : { busca },
      replace: true,
      resetScroll: false,
    })
  }

  const finish = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    onDone()
  }

  return (
    <search>
      <form
        onSubmit={finish}
        className="relative"
      >
        <Icon
          name="search"
          className="pointer-events-none absolute top-1/2 left-2 size-5 -translate-y-1/2 text-muted max-lg:left-3"
        />

        <input
          ref={ref}
          type="search"
          enterKeyHint="search"
          defaultValue={query}
          onChange={(event) => void find(event)}
          aria-label={t('app.searchSkill')}
          placeholder={t('app.searchSkill')}
          className="h-11 w-full rounded-row border border-field-edge bg-raised pr-3 pl-9.5 placeholder:text-muted max-lg:pl-10.5 lg:h-9.5"
        />
      </form>
    </search>
  )
}
