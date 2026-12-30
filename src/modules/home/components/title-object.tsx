type TitleObjectProps = {
  kind: 'boxes' | 'clean' | 'cursor' | 'down' | 'switch'
}

/** A small thing alive inside a title, which says the same as the words around it. */
export const TitleObject = ({ kind }: TitleObjectProps) => {
  return (
    <i
      aria-hidden="true"
      data-kind={kind}
      className="title-object"
    >
      {kind === 'boxes' && (
        <>
          <b />
          <b />
          <b />
        </>
      )}

      {kind === 'switch' && <b />}

      {kind === 'down' && (
        <svg viewBox="0 0 20 20">
          <path d="M10 4v11M5 10.5l5 5 5-5" />
        </svg>
      )}
    </i>
  )
}
