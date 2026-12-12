import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright";
import type { Measurement } from "./measurement.mts";

type Viewport = { width: number; height: number };

type CropFinding = {
  measurement: Measurement;
  clip: { x: number; y: number; width: number; height: number };
  file: string;
};

type FindingEntry = CropFinding | { measurement: Measurement; reason: "outside-capture" };

export function fontSource() {
  const font = readFileSync(new URL("../assets/GeistMono-Light.woff2", import.meta.url));
  return "url(data:font/woff2;base64," + font.toString("base64") + ")";
}

export function cropSize(viewport: Viewport) {
  return { width: Math.min(viewport.width, 700), height: Math.min(viewport.height, 220) };
}

function planFindings(findings: Measurement[], viewport: Viewport, slug: string): FindingEntry[] {
  const { width, height } = cropSize(viewport);
  const visible = ({ x, y }: Measurement["point"]) =>
    x >= 0 && y >= 0 && x <= viewport.width && y <= viewport.height;

  const cropStart = (value: number, other: number, size: number, limit: number) => {
    const midpoint = Math.abs(value - other) < size - 32 ? (value + other) / 2 : value;
    return Math.min(limit - size, Math.max(0, Math.round(midpoint - size / 2)));
  };

  return findings.map((measurement, index) => {
    const reference = measurement.referencePoint ?? measurement.point;
    const anchor = visible(measurement.point) ? measurement.point : reference;
    if (!visible(anchor)) return { measurement, reason: "outside-capture" };

    const clip = {
      x: cropStart(anchor.x, reference.x, width, viewport.width),
      y: cropStart(anchor.y, reference.y, height, viewport.height),
      width,
      height,
    };
    return { measurement, clip, file: `${slug}-finding-${index + 1}.png` };
  });
}

// Playwright runs this function inside Chromium.
async function renderCrops({
  imageUrl,
  entries,
  viewport,
  font,
}: {
  imageUrl: string;
  entries: CropFinding[];
  viewport: Viewport;
  font: string;
}) {
  document.fonts.add(await new FontFace("Geist Mono", font, { weight: "300" }).load());
  const source = new Image();
  source.src = imageUrl;
  await source.decode();
  const scale = source.naturalWidth / viewport.width;
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Could not create the Gridlines evidence canvas");

  function wrap(text: string, width: number, context: CanvasRenderingContext2D): string[] {
    const lines: string[] = [];
    let line = "";
    for (const word of text.trim().split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (line && context.measureText(next).width > width) {
        lines.push(line);
        line = word;
        continue;
      }
      line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  return entries.map(({ measurement, clip, file }) => {
    const width = Math.max(360, clip.width);
    pen.font = "300 14px Geist Mono";
    const title = wrap(measurement.location, width - 28, pen);
    const header = 86 + title.length * 20;
    canvas.width = width * scale;
    canvas.height = (header + clip.height) * scale;
    pen.scale(scale, scale);
    pen.fillStyle = "#211f1d";
    pen.fillRect(0, 0, width, header + clip.height);
    pen.fillStyle = "#faf6ef";
    pen.font = "300 14px Geist Mono";
    title.forEach((line, index) => pen.fillText(line, 14, 22 + index * 20, width - 28));
    const { measuredPx, expectedPx, point, referencePoint, physicalAxis } = measurement;
    const measuredColor = "#ff9d9a";
    const expectedColor = "#8fd6c7";
    const column = Math.min(150, (width - 28) / 3);
    const inside = ({ x, y }: Measurement["point"]) =>
      x >= clip.x && y >= clip.y && x <= clip.x + clip.width && y <= clip.y + clip.height;
    const metric = (index: number, label: string, value: number, color: string) => {
      const x = 14 + index * column;
      pen.fillStyle = color;
      pen.font = "300 12px Geist Mono";
      pen.fillText(label, x, header - 55, column - 4);
      pen.font = "300 17px Geist Mono";
      const sign = index === 2 && value > 0 ? "+" : "";
      pen.fillText(`${sign}${Number(value.toFixed(2))} px`, x, header - 35, column - 4);
    };
    metric(0, inside(point) ? "Measured" : "Measured (outside)", measuredPx, measuredColor);
    metric(
      1,
      referencePoint && !inside(referencePoint) ? "Expected (outside)" : "Expected",
      expectedPx,
      expectedColor,
    );
    metric(2, "Difference", measuredPx - expectedPx, "#ff9c77");
    pen.font = "300 12px Geist Mono";
    pen.fillStyle = "#c0bcb5";
    pen.fillText(`Viewport ${viewport.width} × ${viewport.height} CSS px`, 14, header - 12);

    const inset = (width - clip.width) / 2;
    pen.drawImage(
      source,
      clip.x * scale,
      clip.y * scale,
      clip.width * scale,
      clip.height * scale,
      inset,
      header,
      clip.width,
      clip.height,
    );
    pen.save();
    pen.beginPath();
    pen.rect(inset, header, clip.width, clip.height);
    pen.clip();

    const mark = (position: Measurement["point"], color: string, side: number) => {
      if (!inside(position)) return;
      const localX = position.x - clip.x + inset;
      const localY = position.y - clip.y + header;
      pen.save();
      pen.translate(localX, localY);
      if (physicalAxis === "y") pen.rotate(-Math.PI / 2);
      pen.beginPath();
      pen.moveTo(0, 0);
      pen.lineTo(-6, side * 11);
      pen.lineTo(6, side * 11);
      pen.closePath();
      pen.fillStyle = color;
      pen.fill();
      pen.lineWidth = 1.5;
      pen.lineJoin = "round";
      pen.strokeStyle = "#211f1d";
      pen.stroke();
      pen.restore();
    };
    if (referencePoint) mark(referencePoint, expectedColor, -1);
    mark(point, measuredColor, 1);
    pen.restore();
    const [, png] = canvas.toDataURL("image/png").split(",");
    if (!png) throw new Error("Could not encode Gridlines evidence crop: " + file);
    return { file, png };
  });
}

async function captureCrops(
  browser: Browser,
  image: Buffer,
  viewport: Viewport,
  entries: CropFinding[],
) {
  if (entries.length === 0) return [];

  const page = await browser.newPage({ viewport });
  try {
    return await page.evaluate(renderCrops, {
      font: fontSource(),
      imageUrl: `data:image/png;base64,${image.toString("base64")}`,
      entries,
      viewport,
    });
  } finally {
    await page.close();
  }
}

export async function writeFindings(
  browser: Browser,
  image: Buffer,
  viewport: Viewport,
  outDir: string,
  slug: string,
  findings: Measurement[],
): Promise<Map<Measurement, string>> {
  const entries = planFindings(findings, viewport, slug);
  const plannedCrops = entries.filter((entry) => "clip" in entry);
  const images = await captureCrops(browser, image, viewport, plannedCrops);
  for (const { file, png } of images) {
    writeFileSync(join(outDir, file), Buffer.from(png, "base64"));
  }

  writeFileSync(
    join(outDir, `${slug}-findings.json`),
    JSON.stringify({ viewport, findings: entries }, null, 2),
  );
  return new Map(plannedCrops.map(({ measurement, file }) => [measurement, file]));
}
