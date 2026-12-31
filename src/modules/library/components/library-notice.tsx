import { Link } from '@tanstack/react-router'

import type { Session } from '#shared/backend'
import { t } from '#shared/i18n'
import { Notice, useOnline } from '#shared/ui'

import { readLibraryNews } from '../library.service'

type LibraryNoticeProps = {
  session: Session
  today: string
  /** The page already says it, larger. */
  isSaid: boolean
}

/** What to solve before using the skills, one thing at a time. */
export const LibraryNotice = ({ session, today, isSaid }: LibraryNoticeProps) => {
  const isOnline = useOnline()

  const news = readLibraryNews(session, today)

  if (!isOnline) {
    return <Notice title={t('library.offlineTitle')}>{t('library.offlineText')}</Notice>
  }

  if (news === null || isSaid) return null

  return (
    <Notice
      title={news.title}
      action={
        <Link
          to={news.to}
          className="button button-small px-5.5 font-semibold button-light max-md:w-full"
        >
          {news.action}
        </Link>
      }
    >
      {news.text}
    </Notice>
  )
}
