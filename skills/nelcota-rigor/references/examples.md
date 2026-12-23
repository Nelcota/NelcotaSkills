# Examples

What usually happens, what should, and why the difference matters.

## Follow the change to where it ends

**A mistake.** "The orders spreadsheet breaks when the name has quotes."

Wrong: fix `replace('"', '""')` in `export.ts`, which only escapes the first
quote, and report "fixed".

Right: search for the operation (`grep -rn 'replace(.*"' src`), not for the name
`export`. The customers and the stock spreadsheets have their own copies, one of
them written with a regular expression. Same change, same reason: fix the three
and list them.

**A name.** "Rename `createdAt` to `purchasedAt` on the order."

Wrong: replace every `createdAt` that the search finds. The tests pass, and the
order's timeline silently loses its first date.

Right: search for the stem too. The timeline reads
``order[`${step}At`]`` over `['created', 'paid', 'sent']`, which no search for
`createdAt` finds. The carrier's API requires the field `createdAt` in the JSON it
receives: that one keeps its name, filled from the new field.

**A permission.** "Let sellers refund up to R$ 100."

Wrong: allow it in `refund()`, test the function, report "sellers can refund now".
The menu still hides Refunds from them.

Right: walk the seller's path. The menu entry has to show, the refund has to pass
up to the limit, and the full cancellation, which uses the same permission, has
to stay closed. Then the limit: per refund or per order? Choose the safer one
(per order, adding up what was already refunded) and say so.

**Data to merge.** "Delete the repeated customers, keep one of each."

Wrong: remove the repeated lines. Their orders and points now belong to nobody.

Right: find what points to a customer id, move the orders and add up the points,
then delete. Two customers with the same name and different tax ids are two
people: keep both and say so. When the copies disagree (two e-mails), say which
one stayed.

**A shared function.** "Commission came out one cent short. Change `Math.floor` to
`Math.round` in `part`."

Wrong: change it. Discounts, fines and interest use `part` too, and all of them
move by a cent.

Right: read `docs/commission.md` first. It says commission is always rounded down,
by contract. Quote it, say what else the change would move, and ask.

**A bug that wrote data.** "Orders with a coupon are closing with the discount
twice."

Right: fix the code, then count the orders already saved with the wrong total and
name them in the report, with a recommendation. Do not rewrite them unasked: some
may have been paid.

## Read first

**Request:** "Format the price on the order page as currency."

Wrong: write a new `formatPrice` with `toFixed(2)` and a hard-coded `R$`.

Right: search first, find `src/shared/format/money.ts` already exporting
`formatMoney(cents, locale)`, and use it.

## Ask, assume or push back

**Request:** "Export the users to a file."

The format changes the whole job (CSV for a spreadsheet, JSON for another
system), which fields to include touches privacy, and nothing in the repository
answers it. Ask once:

> Should the export be CSV (opens in Excel) or JSON (for another system)? I'd go
> with CSV with name, email and signup date, leaving out password hashes and
> internal IDs.

**Request:** "Add a loading state to the save button."

The repository already has a `<Button loading>` prop used in three forms. Do
not ask which spinner to use: use the existing prop and say "Used the existing
`loading` prop on `Button`, same as the profile form."

**Request:** "Add a retry loop around this payment call."

Push back before writing it: retrying a charge can bill the customer twice. The
fix that gets the user what they want is an idempotency key, then a retry. Say
so in two sentences and let them choose.

## Change only what that takes

**Request:** "Let the user sort the table by date."

Wrong:

```ts
type SortConfig<T> = {
  key: keyof T
  direction: 'asc' | 'desc'
  comparator?: (a: T, b: T) => number
  nullsFirst?: boolean
}

const createSorter = <T,>(config: SortConfig<T>) => { /* 40 lines */ }
```

Right:

```ts
const byDateDesc = (a: Order, b: Order) => b.createdAt.getTime() - a.createdAt.getTime()
```

plus the toggle for direction, because the request implies both directions.
Generalize when a second column needs sorting, not before.

**Error handling.** `JSON.parse` on a file the user picked can fail: handle it
and show a message. `items[0]` right after `if (items.length === 0) return` cannot
be undefined: do not add a second check.

## Leaving the rest alone

**Request:** "Fix the off-by-one in `paginate`."

Wrong diff: the fix, plus `var` changed to `const` across the file, the helpers
reordered alphabetically, and a comment block rewritten.

Right diff: the one line that fixes the bound, a test for the last page, and a
note at the end:

> `paginate.ts` also has an unused `legacyOffset` export. Left it alone.

## Prove it

**Request:** "Users with an apostrophe in their name can't sign up."

1. Reproduce: a test that signs up `O'Brien` and fails with the same error the
   user saw.
2. Fix the cause (the name was interpolated into a query instead of passed as a
   parameter).
3. Run the test: passes. Run the auth test suite: passes.
4. Report: "Reproduced with a test for `O'Brien`, fixed by parameterizing the
   insert in `users.repo.ts`. The new test and the auth suite pass."

**Tests already green.** "A 10% coupon on R$ 100 of products plus R$ 20
shipping gives R$ 108; it should be R$ 110." The suite passes, because the coupon
test asserts `10800`. Wrong: run the suite, fix, change `10800` to `11000`, run
again, report "tested". Right: run the user's cart through the current code and
see `10800`, so the bug is reproduced; then fix, see `11000`, and correct the old
expectation, saying in the report that it encoded the bug. Do not add a second
test with the same numbers: the corrected one is the regression test.

**Faking a pass.** A snapshot test fails after a change to the header. Wrong:
run with `-u` to update the snapshot. Right: look at the diff of the snapshot,
confirm the new header is what was asked for, then update it and say so.

## When a fix does not work

**Symptom:** `Cannot read properties of undefined (reading 'id')` in the
dashboard.

Wrong: add `user?.id`, then `user?.id ?? ''`, then a `try` around the render.

Right: find where `user` comes from, see that the dashboard renders before the
session request resolves, and fix that: render the loading state until the
session exists. Remove the `?.` added on the way, because `user` is now never
undefined at that point.

## Reviewing someone else's change

**Request:** "Review this PR that fixes the timeout on the reports page."

Wrong: "Looks good overall! Consider renaming `data` to `reportData` and adding
JSDoc. Maybe extract the query into a helper."

Right:

> 1. `reports.service.ts:42` raises the timeout from 5 to 60 seconds. The slow
>    query is still slow, so a report with 10,000 rows will still hang the page,
>    just longer. The cause is the missing index on `orders.created_at` (the
>    query plan in the PR description shows a full scan). Fairly sure.
> 2. `reports.test.ts:18` now mocks `runQuery`, the function the fix is about,
>    so the test passes whatever the query does. Sure.
> 3. The PR also reformats `export.ts`, which is unrelated to the timeout.
>
> No other defects found. I did not run the PR locally.

## Report

Wrong:

> Done! I've implemented the export feature and it should work great.

Right:

> Added CSV export to the users page (`users/export.ts`, `users-page.tsx`).
> Verified: unit tests for the CSV builder pass, and I exported the seed data
> and opened the file: 50 rows, three columns. Not verified: export of more than
> 10,000 users, since the seed is small. Assumed CSV over JSON, as discussed.
> Noticed `users-page.tsx` fetches the list twice on mount; left it alone.
