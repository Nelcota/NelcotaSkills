import { inspect, isDeepStrictEqual } from "node:util";
import { resolveRetryLimit } from "./retry-limit.mts";

export type Sample<T> = { label: string; create: () => T };
type Outcome = { kind: "return" | "throw"; value: unknown };

function observe<T>(run: (input: T) => unknown, input: T): Outcome {
  try {
    return { kind: "return", value: run(input) };
  } catch (error) {
    return { kind: "throw", value: error };
  }
}

// Each side receives its own input. Return any observable writes alongside the result.
export function compareBehavior<T>(
  samples: readonly Sample<T>[],
  before: (input: T) => unknown,
  after: (input: T) => unknown,
) {
  return samples.map(({ label, create }) => {
    const original = observe(before, create());
    const proposed = observe(after, create());
    return {
      label,
      before: original,
      after: proposed,
      changed: !isDeepStrictEqual(original, proposed),
    };
  });
}

function describe(outcome: Outcome) {
  const { kind, value } = outcome;
  if (kind === "throw" && value instanceof Error) return `throws ${value.name}: ${value.message}`;
  return (kind === "throw" ? "throws " : "") + inspect(value, { breakLength: Infinity });
}

export function display(rows: ReturnType<typeof compareBehavior>) {
  console.table(
    rows.map(({ label, before, after, changed }) => ({
      input: label,
      before: describe(before),
      after: describe(after),
      changed,
    })),
  );
}

export const fallbackSamples = [null, undefined, 0, -0, false, "", NaN, " ", "0", 5].map(
  (value) => ({
    label: inspect(value),
    create: () => value,
  }),
);

if (import.meta.main) {
  console.log("Fallback with || 10 versus ?? 10");
  display(
    compareBehavior(
      fallbackSamples,
      (value) => value || 10,
      (value) => value ?? 10,
    ),
  );

  console.log("Retry limit with ?? 3 versus the patch contract");
  const patches: Sample<Record<string, unknown>>[] = [
    { label: "omitted", create: () => ({}) },
    ...[undefined, null, 0, 2, false, "0", -1].map((retries) => ({
      label: inspect({ retries }),
      create: () => ({ retries }),
    })),
  ];
  display(
    compareBehavior(
      patches,
      (patch) => patch.retries ?? 3,
      (patch) => resolveRetryLimit(3, patch),
    ),
  );
}
