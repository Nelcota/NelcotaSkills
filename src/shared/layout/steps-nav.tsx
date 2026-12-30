import { t } from '#shared/i18n'
import { Icon } from '#shared/ui'

const STEPS = ['app.stepAccount', 'app.stepPayment', 'app.stepConnect'] as const

type StepsNavProps = {
  /** Which step the person is on, from 0. */
  current: 0 | 1 | 2
}

/** Where the person is in the purchase. A phone shows only the current step. */
export const StepsNav = ({ current }: StepsNavProps) => {
  return (
    <ol
      aria-label={t('app.steps')}
      className="flex items-center gap-3 text-info"
    >
      {STEPS.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? 'step' : undefined}
          className="hidden items-center gap-3 before:h-px before:w-5.5 before:bg-edge-strong first:before:hidden aria-[current=step]:flex aria-[current=step]:font-semibold aria-[current=step]:text-text max-lg:before:hidden lg:flex"
        >
          <span className="flex items-center gap-2">
            {index === current && (
              <span
                aria-hidden="true"
                className="size-2 rounded-pill bg-accent"
              />
            )}

            {index < current && (
              <Icon
                name="check"
                className="size-4 text-text"
              />
            )}

            {t(step)}
          </span>
        </li>
      ))}
    </ol>
  )
}
