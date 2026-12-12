// The caller has already validated the patch object. Only own fields are edits.
export function resolveRetryLimit(
  current: number | null,
  patch: Record<string, unknown>,
): number | null {
  if (!Object.hasOwn(patch, "retries")) {
    return current;
  }

  const retries = patch.retries;

  if (retries === null) {
    return null;
  }

  if (typeof retries !== "number" || !Number.isSafeInteger(retries)) {
    throw new TypeError("Expected a safe integer or null");
  }

  if (retries < 0) {
    throw new RangeError("Retries must be nonnegative");
  }

  return retries;
}
