import { Icon } from './icon'

type CheckListProps = {
  items: readonly string[]
}

/** Short facts, each with a check. */
export const CheckList = ({ items }: CheckListProps) => {
  return (
    <ul className="grid gap-2.5">
      {items.map((item) => (
        <li
          key={item}
          className="flex gap-3"
        >
          <span className="flex h-lh items-center">
            <Icon
              name="check"
              className="size-4.5 shrink-0"
            />
          </span>

          {item}
        </li>
      ))}
    </ul>
  )
}
