export type Rgb = readonly [number, number, number];
export type Rgba = readonly [number, number, number, number];
export type Bin = { color: [number, number, number]; count: number };
export type Level = "AA" | "AAA";

function linear(value: number) {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2 relative luminance of an sRGB color with 0-255 channels. */
export function luminance([r, g, b]: Rgb) {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG 2 contrast ratio, from 1 to 21. It is never rounded before comparison. */
export function contrast(a: Rgb, b: Rgb) {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

/** Paints a translucent color over an opaque background. */
export function over([r, g, b, a]: Rgba, background: Rgb, opacity = 1): Rgb {
  const alpha = Math.min(1, Math.max(0, a * opacity));
  return [
    r * alpha + background[0] * (1 - alpha),
    g * alpha + background[1] * (1 - alpha),
    b * alpha + background[2] * (1 - alpha),
  ];
}

export function hex(color: Rgb) {
  return `#${color.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;
}

/** 14pt (18.667px) bold or 18pt (24px) regular. The small margin allows for rounded computed sizes. */
export function isLargeText(fontSize: number, fontWeight: number) {
  return fontSize >= 24 || (fontSize >= 56 / 3 - 0.005 && fontWeight >= 700);
}

export function requiredRatio(kind: "text" | "non-text", large: boolean, level: Level) {
  if (kind === "non-text") return 3;
  if (level === "AAA") return large ? 4.5 : 7;
  return large ? 3 : 4.5;
}

export function dominant(bins: Bin[] | undefined): Rgb | null {
  if (!bins?.length) return null;
  return bins.reduce((best, bin) => bin.count > best.count ? bin : best).color;
}

export type Measurement = {
  /** Contrast at the 5th percentile of sampled background pixels. */
  worst: number;
  /** Contrast at the median background pixel. */
  typical: number;
  foreground: Rgb;
  background: Rgb;
  /** False when the sampled background contains clearly different colors. */
  uniform: boolean;
};

export function measure(foreground: Rgba, bins: Bin[] | undefined, opacity = 1): Measurement | null {
  const total = bins?.reduce((sum, { count }) => sum + count, 0) ?? 0;
  if (!bins || !total) return null;

  const rows = bins.map(({ color, count }) => {
    const painted = over(foreground, color, opacity);
    return { ratio: contrast(painted, color), count, color, painted };
  }).sort((a, b) => a.ratio - b.ratio);

  function percentile(share: number) {
    let seen = 0;
    for (const row of rows) {
      seen += row.count;
      if (seen >= share * total) return row;
    }
    return rows.at(-1)!;
  }

  const worst = percentile(0.05);
  const typical = percentile(0.5);
  // Compare the darkest and lightest backgrounds after trimming 5% of pixels at each end.
  const byLuminance = [...bins].sort((a, b) => luminance(a.color) - luminance(b.color));
  function backgroundAt(share: number) {
    let seen = 0;
    for (const bin of byLuminance) {
      seen += bin.count;
      if (seen >= share * total) return bin.color;
    }
    return byLuminance.at(-1)!.color;
  }
  const spread = contrast(backgroundAt(0.05), backgroundAt(0.95));

  return {
    worst: worst.ratio,
    typical: typical.ratio,
    foreground: worst.painted,
    background: worst.color,
    uniform: spread < 1.25,
  };
}

export function round(ratio: number) {
  return Math.floor(ratio * 100) / 100;
}
