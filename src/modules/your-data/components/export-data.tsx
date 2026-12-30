import { backend, type Session, useAction } from '#shared/backend'
import { FailureNotice } from '#shared/form'
import { t } from '#shared/i18n'
import { BusyButton, Icon, useDownload } from '#shared/ui'

import { listExported } from '../your-data.service'
import { DataSection } from './data-section'

const FILE_NAME = 'NelcotaSkills-seus-dados.json'

type ExportDataProps = {
  session: Session
}

/** Everything about the account in one file. */
export const ExportData = ({ session }: ExportDataProps) => {
  const { isBusy, error, run } = useAction()
  const { isDownloaded, download } = useDownload()

  const save = async () => {
    const outcome = await run(backend.account.exportData)

    if (outcome.ok) {
      download({ name: FILE_NAME, type: 'application/json', text: outcome.value })
    }
  }

  return (
    <DataSection
      title={t('yourData.exportTitle')}
      text={t('yourData.exportText')}
    >
      <ul className="mt-5 mb-6 flex flex-wrap gap-x-7 gap-y-2.5">
        {listExported(session).map((item) => (
          <li
            key={item}
            className="flex items-center gap-2.5"
          >
            <Icon
              name="check"
              className="size-4.5"
            />

            {item}
          </li>
        ))}
      </ul>

      <div className="grid gap-4">
        <BusyButton
          type="button"
          isBusy={isBusy}
          busyLabel={t('yourData.exporting')}
          onClick={() => void save()}
          className="button button-light lg:justify-self-start"
        >
          <span aria-live="polite">
            {t(isDownloaded ? 'yourData.exported' : 'yourData.export')}
          </span>
        </BusyButton>

        <FailureNotice
          error={error}
          title={t('yourData.exportFailed')}
          reassurance={t('yourData.exportSafe')}
        />
      </div>
    </DataSection>
  )
}
