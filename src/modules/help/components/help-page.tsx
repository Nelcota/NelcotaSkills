import { t } from '#shared/i18n'
import { LitTop, SiteFooter, VisitorHeader } from '#shared/layout'

import { labelOfTopic, listShortcuts } from '../help.service'
import { useHelpForm, type HelpForm } from '../hooks/use-help-form'
import { MessageForm } from './message-form'
import { MessageSent } from './message-sent'
import { Shortcuts } from './shortcuts'
import { TopicField } from './topic-field'

type AskingProps = {
  form: HelpForm
}

/** The subject first. Choosing one opens what solves it now, and the message for the rest. */
const Asking = ({ form }: AskingProps) => {
  const { session, draft, change } = form
  const { topic } = draft

  const shortcuts = topic === null ? [] : listShortcuts(topic, session !== null)

  return (
    <>
      <TopicField
        value={topic}
        onChange={(next) => change({ topic: next })}
      />

      <output className="sr-only">
        {topic !== null && t('help.opened', { topic: labelOfTopic(topic) })}
      </output>

      {topic !== null && (
        <div
          key={topic}
          className="mt-12 grid animate-enter gap-x-14 gap-y-12 lg:mt-16 lg:grid-cols-[1fr_2fr]"
        >
          {shortcuts.length > 0 && <Shortcuts names={shortcuts} />}

          <section
            aria-labelledby="message-title"
            className={shortcuts.length > 0 ? '' : 'lg:col-span-2'}
          >
            <h2
              id="message-title"
              className="mb-6 text-heading"
            >
              {t(shortcuts.length > 0 ? 'help.orWrite' : 'help.write')}
            </h2>

            <MessageForm form={form} />
          </section>
        </div>
      )}
    </>
  )
}

/** Help: what can be solved right now, and a message for the rest. */
export const HelpPage = () => {
  const form = useHelpForm()

  const { session, ticket } = form

  return (
    <div className="relative isolate overflow-x-clip">
      <LitTop />

      <VisitorHeader />

      <main
        id="content"
        className="page pt-14 pb-24 lg:pt-20 lg:pb-32"
      >
        <header className="mb-10 text-center lg:mb-14">
          <h1 className="text-hero text-balance">
            {t(ticket === null ? 'help.title' : 'help.received')}
          </h1>

          {ticket === null && <p className="mt-5 text-lead text-info">{t('help.choose')}</p>}
        </header>

        {ticket === null ? (
          <Asking form={form} />
        ) : (
          <MessageSent
            ticket={ticket}
            isCustomer={session !== null}
            onAnother={form.startAgain}
          />
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
