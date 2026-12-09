import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright";
import type { Measurement } from "./measurement.mts";

export async function writeFindings(
  browser: Browser,
  image: Buffer,
  viewport: { width: number; height: number },
  outDir: string,
  slug: string,
  findings: Measurement[],
): Promise<Map<Measurement, string>> {
  const paths = new Map<Measurement, string>();
  const entries = findings.map((measurement, index) => {
    const { x, y } = measurement.point;
    const reference = measurement.referencePoint ?? measurement.point;
    const visible = (point: Measurement["point"]) =>
      point.x >= 0 && point.y >= 0 && point.x <= viewport.width && point.y <= viewport.height;
    if (!visible(measurement.point) && !visible(reference)) {
      return { measurement, reason: "outside-capture" as const };
    }

    const width = Math.min(viewport.width, 700);
    const height = Math.min(viewport.height, 220);
    const start = (value: number, other: number, size: number, limit: number) => {
      const midpoint = Math.abs(value - other) < size - 32 ? (value + other) / 2 : value;
      return Math.min(limit - size, Math.max(0, Math.round(midpoint - size / 2)));
    };
    const xStart = visible(measurement.point) ? x : reference.x;
    const yStart = visible(measurement.point) ? y : reference.y;
    const clip = {
      x: start(xStart, reference.x, width, viewport.width),
      y: start(yStart, reference.y, height, viewport.height),
      width,
      height,
    };
    return { measurement, clip, file: `${slug}-finding-${index + 1}.png` };
  });

  if (entries.some(({ clip }) => clip)) {
    const sheet = await browser.newPage({ viewport });
    try {
      const crops = await sheet.evaluate(async ({ imageUrl, entries, viewport }) => {
        const source = new Image();
        source.src = imageUrl;
        await source.decode();
        const scale = source.naturalWidth / viewport.width;
        const canvas = document.createElement("canvas");
        const pen = canvas.getContext("2d");
        if (!pen) throw new Error("Could not create the Gridlines evidence canvas");

        function wrap(text: string, width: number): string[] {
          const lines: string[] = [];
          let line = "";
          for (const word of text.trim().split(/\s+/)) {
            const next = line ? line + " " + word : word;
            if (line && pen && pen.measureText(next).width > width) {
              lines.push(line);
              line = word;
            } else {
              line = next;
            }
          }
          if (line) lines.push(line);
          return lines;
        }

        return entries.flatMap(({ measurement, clip, file }) => {
          if (!clip || !file) return [];
          const width = Math.max(360, clip.width);
          pen.font = "bold 14px system-ui";
          const title = wrap(measurement.location, width - 28);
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
          pen.fillText(`Measured ${measuredPx} px · Expected ${expectedPx} px`, 14, header - 38);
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
          return [{ file, png: canvas.toDataURL("image/png").split(",")[1] ?? "" }];
        });
      }, { imageUrl: `data:image/png;base64,${image.toString("base64")}`, entries, viewport });

      for (const { file, png } of crops) {
        writeFileSync(join(outDir, file), Buffer.from(png, "base64"));
      }
      for (const { measurement, file } of entries) {
        if (file) paths.set(measurement, file);
      }
    } finally {
      await sheet.close();
    }
  }

  writeFileSync(join(outDir, `${slug}-findings.json`), JSON.stringify({ viewport, findings: entries }, null, 2));
  return paths;
}
