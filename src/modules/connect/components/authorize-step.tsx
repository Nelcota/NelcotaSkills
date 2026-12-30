import type { DeviceRequest } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, CheckList, Icon, Sentence } from '#shared/ui'

import type { Connect } from '../hooks/use-connect'
import { ConnectHeading } from './connect-heading'

type AuthorizeStepProps = {
  connect: Connect
  request: DeviceRequest
  email: string
  skillCount: number
}

const RequestCard = ({
  request,
  skillCount,
}: Omit<AuthorizeStepProps, 'connect' | 'email'>) => {
  return (
    <div className="lit-edge relative rounded-box well">
      <div className="flex items-center gap-4 border-b border-edge p-4.5">
        <span className="grid size-15 shrink-0 place-items-center rounded-box border border-edge">
          <Icon
            name={request.kind === 'laptop' ? 'laptop' : 'computer'}
            className="size-7"
          />
        </span>

        <p className="min-w-0">
          <b className="block font-semibold wrap-anywhere">{request.name}</b>

          <span className="block text-note text-muted">
            {t('connect.requestNow', { system: request.system })}
          </span>
        </p>
      </div>

      <div className="grid gap-6 p-4.5">
        <CheckList
          items={[t('connect.useSkills', { count: skillCount }), t('connect.getUpdates')]}
        />

        <p className="text-note text-muted">{t('connect.noAccess')}</p>
      </div>
    </div>
  )
}

/** A computer asks to use the skills: the person says whether it is theirs. */
export const AuthorizeStep = ({ connect, request, email, skillCount }: AuthorizeStepProps) => {
  return (
    <div className="grid animate-enter gap-5.5">
      <ConnectHeading title={t('connect.authorizeHeading')}>
        <Sentence
          text={t('connect.authorizeFor', { email })}
          part={email}
        />
      </ConnectHeading>

      <RequestCard
        request={request}
        skillCount={skillCount}
      />

      <div className="grid grid-cols-2 gap-3">
        <BusyButton
          type="button"
          isBusy={connect.isDenying}
          busyLabel={t('connect.denying')}
          onClick={() => void connect.deny()}
          className="button px-3 button-outline"
        >
          {t('connect.notMe')}
        </BusyButton>

        <BusyButton
          type="button"
          isBusy={connect.isAllowing}
          busyLabel={t('connect.allowing')}
          onClick={() => void connect.allow()}
          className="button px-3 button-light"
        >
          {t('connect.allow')}
        </BusyButton>
      </div>

      <FailureNotice
        error={connect.answerError}
        title={t('connect.allowUnavailable')}
      />
    </div>
  )
}
