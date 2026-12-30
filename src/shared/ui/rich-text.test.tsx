import { expect, test } from 'bun:test'

import { render } from '@testing-library/react'

import { t } from '#shared/i18n'

import { RichText } from './rich-text'

test('puts each part in its place and keeps the text around it', () => {
  const { container } = render(
    <RichText
      message="ui.toDefine"
      parts={{ what: <b>{t('ui.copy')}</b> }}
    />,
  )

  expect(container.innerHTML).toBe(`definir: <b>${t('ui.copy')}</b>`)
})
