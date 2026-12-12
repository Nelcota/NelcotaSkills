// Kept self-contained for probeSource(). Resolve only lengths that need no layout mutation.
export type Length = number | string;

export function createLengths() {
  function valid(input: unknown): input is Length {
    return typeof input === "number"
      ? Number.isFinite(input) && input >= 0
      : typeof input === "string" && /^(?:--[\w-]+|var\(--[\w-]+\)|tw:\d+(?:\.\d+)?)$/.test(input);
  }

  function resolve(element: Element, input: Length): number | undefined {
    if (typeof input === "number") return input;
    const tailwind = input.startsWith("tw:");
    const property = tailwind ? "--spacing" : input.replace(/^var\((.*)\)$/, "$1");
    const style = getComputedStyle(element);
    const raw = style.getPropertyValue(property).trim();
    if (!raw) return;
    const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const localSize = parseFloat(style.fontSize);
    const absolute = raw.replace(
      /(\d*\.?\d+)(rem|em)\b/g,
      (_, n, unit) => Number(n) * (unit === "rem" ? rootSize : localSize) + "px",
    );
    try {
      const px = absolute === "0" ? 0 : CSSNumericValue.parse(absolute).to("px").value;
      const result = px * (tailwind ? Number(input.slice(3)) : 1);
      if (Number.isFinite(result) && result >= 0) return result;
    } catch {
      // Missing or relative-to-layout tokens are diagnostics, never a zero fallback.
    }
  }
  return { valid, resolve };
}

export function styleHints(element: Element): string[] {
  const style = getComputedStyle(element);
  const hints: string[] = [];
  for (const property of [
    "margin-top",
    "margin-right",
    "margin-bottom",
    "margin-left",
    "padding-top",
    "padding-right",
    "padding-bottom",
    "padding-left",
    "transform",
    "translate",
    "row-gap",
    "column-gap",
    "justify-content",
    "align-items",
    "overflow-x",
    "overflow-y",
    "white-space",
  ]) {
    const value = style.getPropertyValue(property);
    if (value && !["normal", "none", "visible", "0px", "start", "flex-start"].includes(value)) {
      hints.push(property + ": " + value);
    }
  }
  if (style.position === "relative") {
    for (const property of ["left", "top"] as const) {
      if (parseFloat(style[property])) hints.push(property + ": " + style[property]);
    }
  }
  return hints;
}
