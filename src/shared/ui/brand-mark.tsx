type BrandMarkProps = {
  /** An SVG in public/brands. */
  logo: string
  className?: string
}

/** A brand's mark in one color: the text's, through a mask. The name beside it says whose it is. */
export const BrandMark = ({ logo, className = '' }: BrandMarkProps) => {
  return (
    <span
      aria-hidden="true"
      style={{ maskImage: `url(${logo})` }}
      className={`inline-block shrink-0 bg-current mask-contain mask-center mask-no-repeat ${className}`}
    />
  )
}
