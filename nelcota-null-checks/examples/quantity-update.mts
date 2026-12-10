type QuantityUpdate =
  | { kind: "unchanged" }
  | { kind: "clear" }
  | { kind: "invalid"; reason: "type" | "blank" | "format" | "non-finite" | "range" }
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

  const [whole, fraction = ""] = text.split(".");
  const wholeQuantity = Number(whole);

  if (!Number.isFinite(wholeQuantity)) {
    return { kind: "invalid", reason: "non-finite" };
  }

  if (wholeQuantity > 100 || (wholeQuantity === 100 && /[1-9]/.test(fraction))) {
    return { kind: "invalid", reason: "range" };
  }

  const quantity = Number(text);

  if (quantity <= 0) {
    return { kind: "invalid", reason: "range" };
  }

  return { kind: "set", quantity };
}
