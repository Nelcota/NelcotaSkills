# Patterns

Code that was run. Adapt the names and the look to the project.

- [Select all](#select-all)
- [Acting on many](#acting-on-many)
- [A name that many use](#a-name-that-many-use)
- [Undo instead of a question](#undo-instead-of-a-question)

## Select all

The set of selected ids is the only truth. Every handler changes the set and then
draws; no checkbox is read after something else was drawn.

```js
const selected = new Set()

const draw = () => {
  for (const row of list.rows) {
    const isOn = selected.has(row.dataset.id)
    row.querySelector('input[type="checkbox"]').checked = isOn
  }

  const shown = [...list.rows].map((row) => row.dataset.id)
  const on = shown.filter((id) => selected.has(id)).length

  all.checked = shown.length > 0 && on === shown.length
  all.indeterminate = on > 0 && on < shown.length
  count.textContent = `${selected.size} selected`
  bulk.hidden = selected.size === 0
}

all.addEventListener('change', () => {
  const isOn = all.checked // read once, before anything is drawn

  for (const row of list.rows) {
    if (isOn) selected.add(row.dataset.id)
    if (!isOn) selected.delete(row.dataset.id)
  }

  draw()
})
```

The bug this avoids: a handler that clicks each row's checkbox and compares it with
`event.target.checked`. The first row redraws the header, the header turns itself
off, and the other nineteen compare with the new value.

A deleted row always leaves the set. One that a filter or another page hides either
leaves it too, as below, or stays and the count says so ("12 selected, 3 not in this
search"):

```js
for (const id of selected) {
  if (!shown.includes(id)) selected.delete(id)
}
```

In React the same holds: keep the ids in state, derive `checked`, `indeterminate`
(through a ref) and the count while rendering.

## Acting on many

One request with the ids when the API is yours. It changes what it can and answers
for each one that it could not:

```js
// POST /api/orders/bulk { ids: [...], action: 'archive' }
const actOnMany = (ids, action) => {
  const done = []
  const refused = []

  for (const id of ids) {
    const reason = whyNot(id, action) // null when it may go
    if (reason === null) done.push(apply(id, action))
    if (reason !== null) refused.push({ id, reason })
  }

  save()
  return { done: done.length, refused }
}
```

When the API is not yours, send the requests a few at a time with
`Promise.allSettled`, never with `Promise.all`: one refusal would hide what
happened to the others.

Rows that a written rule protects are known before the click. The button counts
only the ones that can go, so nobody is offered what the rule forbids:

```js
const able = [...selected].filter((id) => canDelete(byId.get(id)))

removeButton.disabled = able.length === 0
removeButton.textContent = able.length === selected.size ? 'Delete' : `Delete ${able.length} of ${selected.size}`
```

On the screen, whatever was refused stays selected, and the message has both
numbers: "12 archived, 2 were not: already sold".

## A name that many use

Tags, categories, rooms, suppliers. Prefer an id with one name. When the project
stores the name itself in each record, one operation changes all of them:

```js
const norm = (name) => name.trim().replace(/\s+/g, ' ')
const isSame = (a, b) => norm(a).localeCompare(norm(b), undefined, { sensitivity: 'accent' }) === 0

const rename = (from, to) => {
  // an existing name with the same letters wins: the two become one, so ask before calling this
  const target = names().find((name) => isSame(name, to) && !isSame(name, from)) ?? norm(to)

  for (const record of records) {
    if (!record.tags.some((tag) => isSame(tag, from))) continue
    const others = record.tags.filter((tag) => !isSame(tag, from) && !isSame(tag, target))
    record.tags = [...others, target]
  }
}

const usedBy = (name) => records.filter((record) => record.tags.some((tag) => isSame(tag, name))).length
```

Ask before joining two ("Urgent already exists. Move these 14 orders to it? It cannot
be undone.") and before removing one, with the number: "Delete the tag Urgent? It leaves 14
orders." The orders stay. When the records are history (visits, doses, payments), do not take
the name out of them: mark it as retired, so it leaves the list to pick from and
stays where it was written.

Then the filter that was using the name has to be cleared, or the list
stays empty with nothing to explain it.

Where to put it: beside the place where the thing is used, such as "Manage tags"
next to the tag filter. A new page in the menu is rarely needed.

## Undo instead of a question

Better than a question for what is done often and can be put back. Keep the record
until the notice is gone, and put it back where it was. Drawing again takes the pressed
button away, and the keyboard focus with it, so give the focus to the row that took its
place, or to the title (`tabindex="-1"`) when the list is empty:

```js
const focusRow = (at) => {
  const row = list.rows[at] ?? list.rows[at - 1]
  const target = row?.querySelector('.delete') ?? title
  target.focus()
}

const remove = (id) => {
  const at = [...list.rows].findIndex((row) => row.dataset.id === id)
  const index = items.findIndex((item) => item.id === id)
  const [item] = items.splice(index, 1)

  save()
  draw()
  focusRow(at)
  notify(`${item.name} deleted`, {
    label: 'Undo',
    run: () => {
      items.splice(index, 0, item)
      save()
      draw()
      focusRow(at)
    },
  })
}
```

The notice stays for at least ten seconds and is a `role="status"` region that was
already on the page. For what many people see at the same time, or what cannot be
put back, ask first.
