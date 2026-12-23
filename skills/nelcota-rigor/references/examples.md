# Examples

What usually happens, what should, and why the difference matters.

## A value

"The card goes up to 12 installments now, not 10."

Wrong: `MAX_INSTALLMENTS = 12`, and the tests pass.

Right: reach also lists the terminal's file reader (`(0[1-9]|10)X`, which would
skip every sale in 11 or 12), the table of fees with 10 items (the eleventh is
free), the banner that says "ten installments" and `price * 0.1` under the photo,
which means one tenth. All four are the same change. The store's own payment book
also stops at 10, but it is another rule: leave it and say so.

## A mistake

"The orders spreadsheet breaks when the name has quotes."

Wrong: fix `replace('"', '""')`, which only escapes the first quote, in
`export.ts`, and say that it is the only place.

Right: reach lists the customers and the stock spreadsheets, each with its own
copy, one written with a regular expression. Same mistake: fix the three, with a
test for each.

## A name

"Rename `createdAt` to `purchasedAt` on the order."

Wrong: replace every `createdAt` the search finds. The timeline, which reads
``order[`${step}At`]`` over `['created', 'paid', 'sent']`, silently loses its
first date.

Right: reach lists the timeline as built from pieces, and the JSON sent to the
carrier. The carrier requires a field called `createdAt`: that one keeps its name,
filled from the new field.

## A permission

"Let sellers refund up to R$ 100."

Wrong: allow it in `refund()`, test the function, say that sellers can refund.
The menu still hides Refunds from them.

Right: walk the seller's path. The menu shows, the refund passes up to the limit,
and the full cancellation, which uses the same permission, stays closed. Per
refund or per order? Per order is the safer choice and can be loosened later:
do it, and say so.

## Someone or something that leaves

"Teo left the store. Take him out of the system."

Wrong: take away his badge and send back a list of questions. New orders still go
to him. Also wrong: erase his line, and this month's commission disappears from
the payroll.

Right: he leaves the team, the badge and the alerts. New orders go in turns to
those who stay. His sales and his commission of the month still show. His
customers need a new owner, and only the user knows who: ask that, and only that.

## A shared function

"Commission came out one cent short. Change `Math.floor` to `Math.round` in
`part`."

Wrong: change it. Discounts, fines and interest use `part` too.

Right: `docs/commission.md` says that commission is always rounded down, by
contract. Quote it, say what else would move by a cent, and ask.

## A request that is the new rule

"The payment reminder reaches people at 5 in the morning. Make it 10."

Wrong: change nothing and ask, because `docs/messages.md` says that messages go
out from 5 to 10.

Right: they decided. Send it at 10, move the end of the window to 11, create the
payment code later so that it is still valid at 10, change the document and the
sentence that customers read, and begin the report with the window that changed.

## A bug that wrote data

"Orders with a coupon are closing with the discount twice."

Right: fix the code, then count the orders already saved with the wrong total,
name them and suggest what to do. Do not rewrite them: some may have been paid.

## A symptom

`Cannot read properties of undefined (reading 'id')` in the dashboard.

Wrong: `user?.id`, then `user?.id ?? ''`, then a `try` around it.

Right: find why `user` is undefined there. The page renders before the session
answers: show the loading state until it does.

## A test that agrees with the bug

A 10% coupon on R$ 100 plus R$ 20 of shipping gives R$ 108 and should give R$ 110.
The suite passes, because the coupon test expects `10800`.

Wrong: fix, change the number, say "tested".

Right: run the user's cart, see `10800`, fix, see `11000`, correct the old
expectation and say in the report that it held the bug.
