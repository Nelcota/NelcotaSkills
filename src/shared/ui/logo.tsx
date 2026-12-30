import { LOGO_PATHS } from './logo-paths'

type LogoProps = {
  className?: string
}

/** The Nelcota mark. It inherits the text color, so it works on any surface. */
export const Logo = ({ className }: LogoProps) => {
  return (
    <svg
      viewBox="0 0 640 640"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <g fill="currentColor">
        {LOGO_PATHS.map((path) => (
          <path
            key={path}
            d={path}
          />
        ))}
      </g>
    </svg>
  )
}
