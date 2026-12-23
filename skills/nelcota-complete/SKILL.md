---
name: nelcota-complete
description: >-
  Use when the user asks for a screen, page or app that keeps things (tasks,
  contacts) or wants each order, product or client to have something
  new: a brand, a person, a group, a note (cria, faz, quero anotar, coloca, dá
  pra pôr, tem que ter, queria ver quem, deixa pronta). First step, before any
  file, however small: finds the missing edit, delete, undo and
  select all, and tries every button.
license: MIT
---

# Nelcota Complete

People ask for "a way to tag orders". They do not add "and to rename a tag I
typed wrong". They find out later, with 200 orders tagged `Urgnte`.

The main thing on the screen usually comes out well. What stays out is the
second thing the request brought along, doing to thirty what works for one, and
trying the buttons. So look there.

```
- [ ] 1. Write the life of every kind of thing
- [ ] 2. Decide each gap: do it, say it, or leave it
- [ ] 3. Build
- [ ] 4. Use the screen
- [ ] 5. Deliver
```

## 1. Write the life of every kind of thing

Before the code, list every kind of thing a person can create or pick on this
screen. **Include the ones the request brings along**: the tag, the category, the
comment, the attachment, the member, the saved filter. A name typed into a free
field that comes back as a suggestion or a filter is a kind of thing too. Then
fill one row for each:

| Thing | Create | See all it holds | Fix | Remove | Who uses it |
|---|---|---|---|---|---|
| Order | form | list, detail | form | asks first | – |
| Tag | on the order | ? | ? | ? | orders, filter |

- **See all it holds**: every field the person fills is shown somewhere
  afterwards. A note that is stored and never appears is lost.
- **Fix**: every field, not only the easy ones. For something others use, one
  fix reaches all of them.
- **Remove**: from one place, and altogether. These are two actions: taking the
  tag off an order does not delete the tag.
- **Who uses it**: what happens to them when it changes or goes.

**A new field with a name in it is a new kind of thing.** "Who is in charge of each
task" looks like one text box. It is a list of people: one gets misspelled, one
leaves, and somebody wants to see only the tasks of one of them, or the tasks of
nobody. Give it a list to pick from, a filter, and its own fix and remove. The
records that already exist do not have it: "none" stays possible, before and after,
or nobody can save an old one until it is filled in.

Read the README, the rules and the API before you call a cell empty: the API may
already have the route, or a rule may forbid the action.

## 2. Decide each gap

**Do it** when a person who made a mistake, or changed their mind, has no way out
without it. This holds even when the API has no route yet: add the route, if the
API is in this project.

**Do it** also for many at once, when the screen is a list that people work
through and what you are adding goes on its rows. Ask how somebody would do it to
thirty rows. If the answer is "open thirty", add: a checkbox per row, select all,
how many are selected, the action, and a way to clear.

**Say it**, in one line at the end, when it is useful but is a decision of
theirs: it needs a new screen, a permission, a cost, or an API you do not own.

**Leave it** when a written rule or the nature of the record forbids it (an issued
invoice, a closed month, a log), when the list is short and fixed, or when it is a
new capability and not a missing part. Export, charts, themes, drag to reorder,
import: nobody is stuck without them. Do not add them, and do not list them.

**The second thing stays second.** What the tag or the person in charge needs is a
name, a way to fix it and a way to remove it, in a small panel beside the place
where it is used. It does not get a phone, notes, a page or a tab of its own.

When the request is to review a screen or leave it ready, the missing action **is**
the work. A warning that customers cannot be edited, delivered with a screen that
still cannot edit them, leaves it as unready as before.

## 3. Build

Tested code for select all, for a shared name fixed or removed everywhere, and
for acting on many: [references/patterns.md](references/patterns.md).

- **Fixing a shared name changes it where it lives**, in one request, and every
  screen and filter follows, in the panel that is open too. When the new name already exists, ask before
  joining the two, since nobody can separate them again. `Urgent` and `urgent `
  are the same name.
- **Removing a name never deletes the records that used it.** The order stays,
  without the tag. What is history (a visit that happened, a dose that was given)
  keeps the name, which only leaves the list to pick from. Say how many use it
  before it goes.
- **Deleting asks first, or can be undone.** Archiving and unticking need neither. The
  pressed button leaves with its row, so move the keyboard focus to the next row.
- **Giving up is a button**, on every form and dialog, and leaves nothing behind.
- **An action on many answers for many**: "12 archived, 2 were not: already sold".
  The ones that failed stay selected.
- **A rule about one row holds for many.** If a closed record cannot be deleted, the
  button on the selection does not offer it either: it is disabled when no selected
  row can go, and says how many can when only some do ("Delete 3 of 5").
- **Select all takes what the count says.** With other pages it takes the rows on the
  screen and offers the whole result, or takes the whole result and says how many
  ("Select all 8,000"). Never act on a row that is out of sight without saying so.
- **What was not possible is said on the screen**, with the reason the server gave.

Follow the look and the words of the screens that already exist.

## 4. Use the screen

A button that is there is not a button that works. "Select all" that ticks one row
of twenty passes every reading of the code. The script presses the buttons in a
real browser. It needs Node 22.18+ (or Bun) and a Chromium, nothing to install:

```sh
node <skill>/scripts/hands.ts <url or html file> --rows "#list tr" \
  --all "#select-all" --count "#selected" --search "#search" \
  --form "#new -> #form -> #cancel" \
  --edit ".edit -> #form -> #save" \
  --bulk "#archive-selected" --remove ".delete" --confirm "#yes" --refuse "#no"
```

Give it what this screen has and leave out the rest. `--edit`, `--remove` and
`--bulk` **write to the data**: start the app on a copy (`cp -r` the project, or a
second data file and port), never on the user's own records. The first press of
`--edit` and `--remove` is inside a row; when the delete button is in the item's
panel, write `--remove ".open -> #delete"`. A `confirm()` of the browser is
answered on its own. When the delete has an undo and no question, pass it with
`--undo`. An app that starts empty needs rows first: `--seed "type:#name=Rice"
--seed "click:#add"`, repeated for a second and a third row with other names.
When the action on many needs a value, give it with `--pick "type:#tag-name=Urgent"`.
`--do` is for what brings the list back after every load, such as its tab.

**Run it once for each row of your table**, not only for the main thing. A panel
that manages tags is a list as well:

```sh
node <skill>/scripts/hands.ts <url> --do "click:#manage-tags" --rows "#tags li" \
  --edit ".rename -> #tag-form -> #tag-save" --remove ".delete"
```

Each use is `PASS`, `FAIL` with what a person would see, or `skipped` with the
option that was missing. A skipped line for something the screen should have is a
gap you left. A refusal that the page explains ("already sold, archive it") is
right: point `--rows` at a row that can go. Fix until none fails.

What the script does not see, check by hand in the browser: after renaming a
shared name, the other screens and the filter show the new one; after acting on
many, the ones that failed are named.

## 5. Deliver

Say what a person can now do, in their words. Name in a line each what you added
beyond the request, what you left out because of a rule, and what you suggest. If
no browser could run, say that the buttons were never pressed.
