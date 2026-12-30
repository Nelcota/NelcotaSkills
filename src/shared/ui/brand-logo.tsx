type BrandLogoProps = {
  /** An SVG in public/brands. */
  logo: string
  className?: string
}

/** A brand's logo in its official colors. The name beside it says whose it is. */
export const BrandLogo = ({ logo, className = '' }: BrandLogoProps) => {
  return (
    <img
      src={logo}
      alt=""
      data-brand={logo
        .split('/')
        .at(-1)
        ?.replace(/\.\w+$/, '')}
      width={24}
      height={24}
      className={`shrink-0 object-contain ${className}`}
    />
  )
}
