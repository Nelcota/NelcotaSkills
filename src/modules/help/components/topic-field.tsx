import type { HelpTopic } from '#shared/backend'
import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

import { TOPICS } from '../help.service'

type TopicFieldProps = {
  value: HelpTopic | null
  onChange: (topic: HelpTopic) => void
}

/** What it is about: the first thing to say, and what opens the rest of the page. */
export const TopicField = ({ value, onChange }: TopicFieldProps) => {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{t('help.topic')}</legend>

      <div className="tile grid grid-cols-2 gap-1.5 p-2 md:grid-cols-5">
        {TOPICS.map((topic) => (
          <label
            key={topic.value}
            htmlFor={`topic-${topic.value}`}
            className="group flex min-h-24 cursor-pointer flex-col justify-between gap-4 rounded-box p-4 text-lead outline-info transition-colors hover:bg-lift has-checked:bg-accent-tint has-focus-visible:outline-3 last:max-md:col-span-2 md:min-h-36 md:p-5"
          >
            <input
              id={`topic-${topic.value}`}
              type="radio"
              name="topic"
              value={topic.value}
              checked={topic.value === value}
              onChange={() => onChange(topic.value)}
              className="sr-only"
            />

            <Icon
              name={topic.icon}
              className="size-6.5 text-muted transition-colors group-has-checked:text-accent"
            />

            {t(topic.label)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
