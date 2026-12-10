import { writeFileSync } from "node:fs";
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

function planFindings(findings: Measurement[], viewport: Viewport, slug: string): FindingEntry[] {
  const width = Math.min(viewport.width, 700);
  const height = Math.min(viewport.height, 220);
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
async function renderCrops({ imageUrl, entries, viewport }: {
  imageUrl: string;
  entries: CropFinding[];
  viewport: Viewport;
}) {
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
    pen.font = "bold 14px system-ui";
    const title = wrap(measurement.location, width - 28, pen);
    const header = 62 + title.length * 20;
    canvas.width = width * scale;
    canvas.height = (header + clip.height) * scale;
    pen.scale(scale, scale);
    pen.fillStyle = "#0f172a";
    pen.fillRect(0, 0, width, header + clip.height);
    pen.fillStyle = "#f8fafc";
    pen.font = "bold 14px system-ui";
    title.forEach((line, index) => pen.fillText(line, 14, 22 + index * 20, width - 28));
    pen.font = "13px system-ui";
    const { measuredPx, expectedPx, point, referencePoint } = measurement;
    pen.fillText(`Measured ${Number(measuredPx.toFixed(2))} px · Expected ${Number(expectedPx.toFixed(2))} px`,
      14, header - 38);
    pen.fillStyle = "#dbeafe";
    pen.fillText(`Viewport ${viewport.width} × ${viewport.height} CSS px`, 14, header - 18);

    const inset = (width - clip.width) / 2;
    pen.drawImage(source, clip.x * scale, clip.y * scale, clip.width * scale, clip.height * scale,
      inset, header, clip.width, clip.height);
    pen.save();
    pen.beginPath();
    pen.rect(inset, header, clip.width, clip.height);
    pen.clip();

    const mark = ({ x, y }: Measurement["point"], color: string) => {
      const localX = x - clip.x + inset;
      const localY = y - clip.y + header;
      pen.beginPath();
      pen.arc(localX, localY, 5, 0, 2 * Math.PI);
      pen.fillStyle = color;
      pen.fill();
      pen.lineWidth = 2;
      pen.strokeStyle = "#0f172a";
      pen.stroke();
    };
    if (referencePoint) mark(referencePoint, "#5eead4");
    mark(point, "#f0abfc");
    pen.restore();
    const [, png] = canvas.toDataURL("image/png").split(",");
    if (!png) throw new Error("Could not encode Gridlines evidence crop: " + file);
    return { file, png };
  });
}

async function captureCrops(browser: Browser, image: Buffer, viewport: Viewport, entries: CropFinding[]) {
  if (entries.length === 0) return [];

  const page = await browser.newPage({ viewport });
  try {
    return await page.evaluate(renderCrops, {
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

  writeFileSync(join(outDir, `${slug}-findings.json`), JSON.stringify({ viewport, findings: entries }, null, 2));
  return new Map(plannedCrops.map(({ measurement, file }) => [measurement, file]));
}
