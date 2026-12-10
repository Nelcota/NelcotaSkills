# Readability examples

The layout examples show where to break lines and group related code. Use the JSX and TypeScript spacing preferences where the formatter leaves those placements open. The callback, named guard, and shared condition examples include refactors that belong in a code improvement request.

- [Profile card](#react-component-with-content-and-an-action) separates content from a button.
- [Contact directory](#react-component-with-hooks-derived-values-and-handlers) groups hooks, derived values, handlers, and JSX.
- [Nested auth form](#nested-auth-form-with-custom-components) shows sibling grouping that survives Oxfmt.
- [Checkbox field](#checkbox-field-with-a-forwarded-callback) simplifies a forwarding callback while preserving its contract.
- [Results panel](#results-panel-with-prioritized-states) makes state priority visible and preserves lazy rendering work.
- [Inline JSX text](#text-around-inline-jsx) preserves rendered spaces when wrapping prose.
- [Order state](#typescript-union-and-function) wraps a union and separates a guard from its fallback.
- [Pagination](#typescript-function-with-validation-calculations-and-a-return-value) formats a function signature, guards, calculations, and the return.
- [Time summary](#typescript-time-summary-with-a-named-validation-condition) shows the default TypeScript spacing and a named condition using `some`.
- [Inventory report](#typescript-inventory-validation-inside-a-loop) shows named validations inside a `for`.
- [Quiz summary](#typescript-quiz-summary-with-one-shared-condition) groups two calculations under one `if`.

## React component with content and an action

Before

```tsx
type ProfileCardProps = { name: string; plan: string; onManage: () => void };
export function ProfileCard({ name, plan, onManage }: ProfileCardProps) {
  const title = `${name}'s subscription`;
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      <p>Current plan: {plan}</p>
      <button
        type="button"
        aria-label={`Manage ${name}'s plan`}
        onClick={onManage}
      >
        Manage plan
      </button>
    </section>
  );
}
```

After

```tsx
type ProfileCardProps = {
  name: string;
  plan: string;
  onManage: () => void;
};

export function ProfileCard({ name, plan, onManage }: ProfileCardProps) {
  const title = `${name}'s subscription`;

  return (
    <section aria-label={title}>

      <h2>{title}</h2>
      <p>Current plan: {plan}</p>

      <button
        type="button"
        aria-label={`Manage ${name}'s plan`}
        onClick={onManage}
      >

        Manage plan
      </button>

    </section>
  );
}
```

The heading and description stay together because both describe the subscription. The blank line before `<button>` makes the action easy to find. The section has one blank line just inside each edge, and the button has one before its text.

## React component with hooks, derived values, and handlers

The `After` is the default when the project leaves JSX spacing open. It shows where to leave blank lines inside containers, before button text, and before the list item returned by `map`.

Before

```tsx
import { useId, useState, type ChangeEvent } from 'react';

type Contact = {
  id: string;
  name: string;
};

export function ContactDirectory({ contacts }: { contacts: Contact[] }) {
  const searchId = useId();
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();
  const matchingContacts = contacts.filter((contact) =>
    contact.name.toLowerCase().includes(normalizedQuery),
  );
  function handleQueryChange(event: ChangeEvent<HTMLInputElement>) {
    setQuery(event.currentTarget.value);
  }
  function handleClearSearch() {
    setQuery('');
  }
  return (
    <section>
      <h2>Contact directory</h2>
      <div>
        <label htmlFor={searchId}>Search by name</label>
        <input id={searchId} value={query} onChange={handleQueryChange} />
        <button type="button" onClick={handleClearSearch} disabled={!query}>
          Clear search
        </button>
      </div>
      <p>{matchingContacts.length} contacts found</p>
      <ul>
        {matchingContacts.map((contact) => (
          <li key={contact.id}>{contact.name}</li>
        ))}
      </ul>
    </section>
  );
}
```

After

```tsx
import { useId, useState, type ChangeEvent } from 'react';

type Contact = {
  id: string;
  name: string;
};

export function ContactDirectory({ contacts }: { contacts: Contact[] }) {
  const searchId = useId();
  const [query, setQuery] = useState('');

  const normalizedQuery = query.trim().toLowerCase();
  const matchingContacts = contacts.filter((contact) =>
    contact.name.toLowerCase().includes(normalizedQuery),
  );

  function handleQueryChange(event: ChangeEvent<HTMLInputElement>) {
    setQuery(event.currentTarget.value);
  }

  function handleClearSearch() {
    setQuery('');
  }

  return (
    <section>

      <h2>Contact directory</h2>

      <div>

        <label htmlFor={searchId}>Search by name</label>
        <input id={searchId} value={query} onChange={handleQueryChange} />

        <button
          type="button"
          onClick={handleClearSearch}
          disabled={!query}
        >

          Clear search
        </button>

      </div>

      <p>{matchingContacts.length} contacts found</p>

      <ul>

        {matchingContacts.map((contact) => (

          <li key={contact.id}>{contact.name}</li>
        ))}

      </ul>

    </section>
  );
}
```

- Keep `useId` and `useState` together. One blank line marks the transition to the search calculation.
- Keep `normalizedQuery` next to `matchingContacts` because both lines are part of calculating the search results.
- Separate the derived values from the first handler. Leave a blank line between the two handler declarations and another before the JSX return.
- In JSX, leave a blank line just inside each edge of `<section>` and separate the heading, search controls, and results. The search controls also have a blank line just inside each edge of their `<div>`. Keep the field label and input together. The clear button uses one prop per line and a blank line before its text.
- In the results, leave a blank line between the count and the list and around the `map` expression inside `<ul>`. The line after `map((contact) => (` separates the callback opening from the returned `<li>`.

## Nested auth form with custom components

This form uses the layout produced by Oxfmt with its default configuration. The stack separates the mascot, header, form, and back navigation. Inside the form, the field, server error, and submit action are sibling groups. The container edges, render callback, and button label use the tighter spacing produced by the formatter. Check the target project's formatter configuration before applying this layout.

```tsx
return (
  <AuthStack>
    <Mascot />

    <div className={screenHeaderVariants()}>
      <AuthHeading>{m.auth_forgot_title()}</AuthHeading>
      <AuthText align="center">{m.auth_forgot_description()}</AuthText>
    </div>

    <AuthForm onSubmit={() => form.handleSubmit()}>
      <form.Field name="email" listeners={KEEP_EMAIL}>
        {(field) => (
          <TextField
            field={field}
            id="email"
            label={m.auth_email_label()}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={m.auth_email_placeholder()}
          />
        )}
      </form.Field>

      {serverError != null && <AuthText tone="error">{serverError}</AuthText>}

      <AuthButton type="submit" pending={isSubmitting}>
        {m.auth_send_link()}
      </AuthButton>
    </AuthForm>

    <div className="flex justify-center">
      <BackLink to="/sign-in" state={{ email: typedEmail }}>
        {m.auth_back_to_sign_in()}
      </BackLink>
    </div>
  </AuthStack>
);
```

## Checkbox field with a forwarded callback

Before

```tsx
<Checkbox
  id={id}
  checked={checked}
  onCheckedChange={(value) => {
    onCheckedChange(value);
  }}
  className="size-5"
/>
```

For a readability refactor, confirm how `Checkbox` invokes its handler. If it supplies only the checked boolean and ignores the result, and changing callback identity is safe, pass the prop directly.

```tsx
<Checkbox id={id} checked={checked} onCheckedChange={onCheckedChange} className="size-5" />
```

If `Checkbox` also passes event details and the field should expose only the boolean, keep the original block callback. It selects the first argument and discards the result. The block is also the conservative choice when only the screenshot is available. Keep the checkbox next to its associated label and let the project's formatter wrap the props.

## Results panel with prioritized states

Before

```tsx
return (
  <section aria-label="Results">
    {isLoading ? (
      <LoadingIndicator />
    ) : error != null ? (
      <ErrorMessage message={error} />
    ) : items.length === 0 ? (
      <EmptyResults />
    ) : (
      renderResults(items)
    )}
  </section>
);
```

After

```tsx
let content: ReactNode;

if (isLoading) {
  content = <LoadingIndicator />;
} else if (error != null) {
  content = <ErrorMessage message={error} />;
} else if (items.length === 0) {
  content = <EmptyResults />;
} else {
  content = renderResults(items);
}

return <section aria-label="Results">{content}</section>;
```

Use the project's type-only import convention for `ReactNode`. Loading still takes precedence over errors and results. `renderResults` runs only when there are items and neither loading nor an error applies. Keeping the `section` in the final return preserves the wrapper across all four states.

## Text around inline JSX

Before

```tsx
export function PlanMessage({ plan }: { plan: string }) {
  return <p>Your current plan is <strong>{plan}</strong>. Manage it in Settings.</p>;
}
```

After

```tsx
export function PlanMessage({ plan }: { plan: string }) {
  return (
    <p>
      Your current plan is{' '}
      <strong>{plan}</strong>. Manage it in Settings.
    </p>
  );
}
```

The explicit space preserves `is Pro` across the newline. The period stays next to the plan name.

## TypeScript union and function

Before

```ts
type OrderState = { status: 'pending' } | { status: 'shipped'; trackingNumber: string } | { status: 'cancelled'; reason: string };
export function orderLabel(order: OrderState): string {
  if (order.status === 'shipped') { return `Tracking ${order.trackingNumber}`; }
  return order.status;
}
```

After

```ts
type OrderState =
  | { status: 'pending' }
  | { status: 'shipped'; trackingNumber: string }
  | { status: 'cancelled'; reason: string };

export function orderLabel(order: OrderState): string {
  if (order.status === 'shipped') {
    return `Tracking ${order.trackingNumber}`;
  }

  return order.status;
}
```

The union variants are easy to scan by status. The blank line separates the special case from the fallback.

## TypeScript function with validation, calculations, and a return value

Before

```ts
export function getPageWindow(
  totalItems: number,
  requestedPage: number,
  pageSize: number,
) {
  if (!Number.isSafeInteger(totalItems) || totalItems < 0) {
    throw new RangeError('Total items must be a non-negative integer.');
  }
  if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) {
    throw new RangeError('Requested page must be a positive integer.');
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new RangeError('Page size must be an integer from 1 to 100.');
  }
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const itemsOnPage = Math.min(pageSize, totalItems - startIndex);
  const endIndex = startIndex + itemsOnPage;
  return {
    currentPage,
    totalPages,
    startIndex,
    endIndex,
  };
}
```

After

```ts
export function getPageWindow(
  totalItems: number,
  requestedPage: number,
  pageSize: number,
) {

  if (!Number.isSafeInteger(totalItems) || totalItems < 0) {
    throw new RangeError('Total items must be a non-negative integer.');
  }

  if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) {
    throw new RangeError('Requested page must be a positive integer.');
  }

  const hasInvalidPageSize =
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100;

  if (hasInvalidPageSize) {
    throw new RangeError('Page size must be an integer from 1 to 100.');
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(requestedPage, totalPages);

  const startIndex = (currentPage - 1) * pageSize;
  const itemsOnPage = Math.min(pageSize, totalItems - startIndex);
  const endIndex = startIndex + itemsOnPage;

  return {
    currentPage,
    totalPages,
    startIndex,
    endIndex,
  };
}
```

- Keep one parameter per line, on consecutive lines, and align `) {` with the declaration. The blank line after `) {` separates the signature from the validation guards. Separate the guards so each parameter and its error are easy to scan.
- Keep the short guards inline. The `After` also names the three page-size checks with `hasInvalidPageSize`, leaving the guard free to show the error path.
- Leave a blank line after the guards. Keep `totalPages` and `currentPage` together because they establish which page to show.
- Separate those values from the index calculations. Keep `startIndex`, `itemsOnPage`, and the exclusive `endIndex` together because they define the range for `slice`.
- Leave a blank line before the final `return` so the result is easy to find.

## TypeScript time summary with a named validation condition

The `After` shows the default TypeScript spacing, including the first blank line inside the `for` body. It also demonstrates a readability refactor using `hasInvalidDuration`, which is evaluated after the target guard and immediately before the duration guard.

Before

```ts
type TimeEntry = { minutes: number; billable: boolean };
export function summarizeTimeEntries(entries: readonly TimeEntry[], targetMinutes: number) {
  if (!Number.isSafeInteger(targetMinutes) || targetMinutes < 1) {
    throw new RangeError('Target must be a positive integer.');
  }
  if (entries.some(({ minutes }) => !Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) {
    throw new RangeError('Entry duration must be between 0 and 1440 minutes.');
  }
  let totalMinutes = 0;
  let billableMinutes = 0;
  for (const entry of entries) {
    totalMinutes += entry.minutes;
    if (entry.billable) {
      billableMinutes += entry.minutes;
    }
  }
  const billablePercent = totalMinutes === 0 ? 0 : Math.round((billableMinutes / totalMinutes) * 100);
  const remainingMinutes = Math.max(0, targetMinutes - totalMinutes);
  const overtimeMinutes = Math.max(0, totalMinutes - targetMinutes);
  return {
    totalMinutes,
    billableMinutes,
    billablePercent,
    remainingMinutes,
    overtimeMinutes,
  };
}
```

After

```ts
type TimeEntry = { minutes: number; billable: boolean };

export function summarizeTimeEntries(
  entries: readonly TimeEntry[],
  targetMinutes: number,
) {

  if (!Number.isSafeInteger(targetMinutes) || targetMinutes < 1) {
    throw new RangeError('Target must be a positive integer.');
  }

  const hasInvalidDuration = entries.some(({ minutes }) =>
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    minutes > 1440
  );

  if (hasInvalidDuration) {
    throw new RangeError('Entry duration must be between 0 and 1440 minutes.');
  }

  let totalMinutes = 0;
  let billableMinutes = 0;

  for (const entry of entries) {

    totalMinutes += entry.minutes;

    if (entry.billable) {
      billableMinutes += entry.minutes;
    }
  }

  const billablePercent =
    totalMinutes === 0 ? 0 : Math.round((billableMinutes / totalMinutes) * 100);

  const remainingMinutes = Math.max(0, targetMinutes - totalMinutes);
  const overtimeMinutes = Math.max(0, totalMinutes - targetMinutes);

  return {
    totalMinutes,
    billableMinutes,
    billablePercent,
    remainingMinutes,
    overtimeMinutes,
  };
}
```

- Keep the duration rules in the predicate and use the named boolean in the guard.
- Leave one blank line after the `for` opening brace and another between the unconditional total and the conditional billable total.

## TypeScript inventory validation inside a loop

The `After` includes a readability refactor. Each named invalid state is evaluated immediately before its guard. The opening blank line in the `for` follows the default TypeScript spacing.

Before

```ts
type StockItem = {
  sku: string;
  onHand: number;
  reserved: number;
};
export function summarizeInventory(items: readonly StockItem[], lowStockThreshold: number) {
  if (!Number.isSafeInteger(lowStockThreshold) || lowStockThreshold < 0) {
    throw new RangeError('Low-stock threshold must be a non-negative integer.');
  }
  let totalOnHand = 0;
  let totalReserved = 0;
  const lowStockSkus: string[] = [];
  for (const item of items) {
    if (!Number.isInteger(item.onHand) || item.onHand < 0 || item.onHand > 1_000_000) {
      throw new RangeError('Invalid on-hand quantity.');
    }
    if (!Number.isInteger(item.reserved) || item.reserved < 0 || item.reserved > item.onHand) {
      throw new RangeError('Invalid reserved quantity.');
    }
    const available = item.onHand - item.reserved;
    totalOnHand += item.onHand;
    totalReserved += item.reserved;
    if (available <= lowStockThreshold) {
      lowStockSkus.push(item.sku);
    }
  }
  const totalAvailable = totalOnHand - totalReserved;
  const reservedPercent =
    totalOnHand === 0 ? 0 : Math.round((totalReserved / totalOnHand) * 100);
  return {
    totalOnHand,
    totalReserved,
    totalAvailable,
    reservedPercent,
    lowStockSkus,
  };
}
```

After

```ts
type StockItem = {
  sku: string;
  onHand: number;
  reserved: number;
};

export function summarizeInventory(
  items: readonly StockItem[],
  lowStockThreshold: number,
) {

  if (!Number.isSafeInteger(lowStockThreshold) || lowStockThreshold < 0) {
    throw new RangeError('Low-stock threshold must be a non-negative integer.');
  }

  let totalOnHand = 0;
  let totalReserved = 0;
  const lowStockSkus: string[] = [];

  for (const item of items) {

    const hasInvalidOnHandQuantity =
      !Number.isInteger(item.onHand) ||
      item.onHand < 0 ||
      item.onHand > 1_000_000;

    if (hasInvalidOnHandQuantity) {
      throw new RangeError('Invalid on-hand quantity.');
    }

    const hasInvalidReservedQuantity =
      !Number.isInteger(item.reserved) ||
      item.reserved < 0 ||
      item.reserved > item.onHand;

    if (hasInvalidReservedQuantity) {
      throw new RangeError('Invalid reserved quantity.');
    }

    const available = item.onHand - item.reserved;
    totalOnHand += item.onHand;
    totalReserved += item.reserved;

    if (available <= lowStockThreshold) {
      lowStockSkus.push(item.sku);
    }
  }

  const totalAvailable = totalOnHand - totalReserved;
  const reservedPercent =
    totalOnHand === 0 ? 0 : Math.round((totalReserved / totalOnHand) * 100);

  return {
    totalOnHand,
    totalReserved,
    totalAvailable,
    reservedPercent,
    lowStockSkus,
  };
}
```

Keep each boolean with its guard. Check the on-hand quantity before comparing it with the reserved quantity, then group the calculations and totals before the conditional low-stock update.

## TypeScript quiz summary with one shared condition

The `Before` shows two calculations gated by `hasAttempts`. The `After` keeps their zero defaults together and calculates both metrics in one `if`.

Before

```ts
type QuizAttempt = {
  studentId: string;
  questionCount: number;
  correctCount: number;
};

export function summarizeQuizAttempts(
  attempts: readonly QuizAttempt[],
  passingScore: number,
) {

  const hasInvalidPassingScore =
    !Number.isInteger(passingScore) ||
    passingScore < 0 ||
    passingScore > 100;

  if (hasInvalidPassingScore) {
    throw new RangeError('Passing score must be an integer from 0 to 100.');
  }

  let totalScore = 0;
  const passedStudentIds: string[] = [];

  for (const attempt of attempts) {

    if (!Number.isSafeInteger(attempt.questionCount) || attempt.questionCount < 1) {
      throw new RangeError('Question count must be a positive integer.');
    }

    const hasInvalidCorrectCount =
      !Number.isInteger(attempt.correctCount) ||
      attempt.correctCount < 0 ||
      attempt.correctCount > attempt.questionCount;

    if (hasInvalidCorrectCount) {
      throw new RangeError('Correct count must be between zero and the question count.');
    }

    const score = Math.round((attempt.correctCount / attempt.questionCount) * 100);
    totalScore += score;

    if (score >= passingScore) {
      passedStudentIds.push(attempt.studentId);
    }
  }

  const attemptCount = attempts.length;
  const hasAttempts = attemptCount !== 0;

  const averageScore = hasAttempts
    ? Math.round(totalScore / attemptCount)
    : 0;

  const passRate = hasAttempts
    ? Math.round((passedStudentIds.length / attemptCount) * 100)
    : 0;

  return {
    attemptCount,
    averageScore,
    passRate,
    passedStudentIds,
  };
}
```

After

```ts
type QuizAttempt = {
  studentId: string;
  questionCount: number;
  correctCount: number;
};

export function summarizeQuizAttempts(
  attempts: readonly QuizAttempt[],
  passingScore: number,
) {

  const hasInvalidPassingScore =
    !Number.isInteger(passingScore) ||
    passingScore < 0 ||
    passingScore > 100;

  if (hasInvalidPassingScore) {
    throw new RangeError('Passing score must be an integer from 0 to 100.');
  }

  let totalScore = 0;
  const passedStudentIds: string[] = [];

  for (const attempt of attempts) {

    if (!Number.isSafeInteger(attempt.questionCount) || attempt.questionCount < 1) {
      throw new RangeError('Question count must be a positive integer.');
    }

    const hasInvalidCorrectCount =
      !Number.isInteger(attempt.correctCount) ||
      attempt.correctCount < 0 ||
      attempt.correctCount > attempt.questionCount;

    if (hasInvalidCorrectCount) {
      throw new RangeError('Correct count must be between zero and the question count.');
    }

    const score = Math.round((attempt.correctCount / attempt.questionCount) * 100);
    totalScore += score;

    if (score >= passingScore) {
      passedStudentIds.push(attempt.studentId);
    }
  }

  const attemptCount = attempts.length;
  const hasAttempts = attemptCount !== 0;

  let averageScore = 0;
  let passRate = 0;

  if (hasAttempts) {
    averageScore = Math.round(totalScore / attemptCount);
    passRate = Math.round((passedStudentIds.length / attemptCount) * 100);
  }

  return {
    attemptCount,
    averageScore,
    passRate,
    passedStudentIds,
  };
}
```

The single `if` shows that both calculations need the same nonzero attempt count. With an empty list, both metrics stay at zero.
