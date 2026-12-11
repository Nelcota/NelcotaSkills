type QuantityUpdate =
  | { kind: "unchanged" }
  | { kind: "clear" }
  | { kind: "invalid"; reason: "type" | "blank" | "format" | "range" | "precision" }
  | { kind: "set"; quantity: number };

export function parseQuantityUpdate(input: unknown): QuantityUpdate {
  if (input === undefined) {
    return { kind: "unchanged" };
  }

  if (input === null) {
    return { kind: "clear" };
  }

  if (typeof input !== "string") {
    return { kind: "invalid", reason: "type" };
  }

  const text = input.trim();

  if (text === "") {
    return { kind: "invalid", reason: "blank" };
  }

  if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) {
    return { kind: "invalid", reason: "format" };
  }

  if (text.startsWith("-")) {
    return { kind: "invalid", reason: "range" };
  }

  const [signedWhole = "", fraction = ""] = text.split(".");
  const whole = signedWhole.replace(/^\+/, "").replace(/^0+(?=\d)/, "");

  // Compare the exact text first: a whole part with more than three digits exceeds 100.
  if (whole.length > 3) {
    return { kind: "invalid", reason: "range" };
  }

  const wholeQuantity = Number(whole);

  if (wholeQuantity > 100 || (wholeQuantity === 100 && /[1-9]/.test(fraction))) {
    return { kind: "invalid", reason: "range" };
  }

  if (!/[1-9]/.test(whole + fraction)) {
    return { kind: "invalid", reason: "range" };
  }

  const quantity = Number(text);

  // Positive text can still be too small for a double and convert to zero.
  if (quantity === 0) {
    return { kind: "invalid", reason: "precision" };
  }

  return { kind: "set", quantity };
}
