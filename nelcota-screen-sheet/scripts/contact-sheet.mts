import { readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser } from "playwright";
import type { Shot } from "./capture.mts";
import type { Plan, Size } from "./plan.mts";

// A common thumbnail height keeps viewport proportions comparable.
// A full-page screenshot shows its top at that height and links to the whole image.
const ROW_HEIGHT = 400;
const SHEET_FILE = /^sheet-\d+\.(?:html|png)$/;
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

function thumbnailWidth([width, height]: Size): number {
  return Math.round((width * ROW_HEIGHT) / height);
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (character) => ESCAPES[character] ?? character);
}

function renderThumbnail(shot: Shot, width: number): string {
  if (!shot.file) {
    return `<div class="empty" style="width: ${width}px; height: ${ROW_HEIGHT}px">${shot.status}</div>`;
  }

  const src = encodeURIComponent(basename(shot.file));
  const alt = escapeHtml(`Screenshot of ${shot.screen} at the ${shot.viewport} viewport`);
  return `<a href="${src}"><img src="${src}" alt="${alt}" width="${width}" height="${ROW_HEIGHT}"></a>`;
}

function renderFigure(shot: Shot, size: Size): string {
  const [width, height] = size;
  const flagged = shot.issues.length ? ` · <b>${shot.issues.length} issue(s)</b>` : "";
  const caption = `${escapeHtml(shot.viewport)} · ${width}×${height}${flagged}`;

  return `          <figure>
            ${renderThumbnail(shot, thumbnailWidth(size))}
            <figcaption>${caption}</figcaption>
          </figure>`;
}

function renderSheet(title: string, rows: Shot[][], sizes: ReadonlyMap<string, Size>): string {
  const sections = rows.map((shots) => {
    const heading = escapeHtml(shots[0]?.screen ?? "");
    const figures = shots.map((shot) => renderFigure(shot, sizes.get(shot.viewport) ?? [1, 1]));

    return `      <section>
        <h2>${heading}</h2>

        <div class="row">
${figures.join("\n\n")}
        </div>
      </section>`;
  });

  const heading = escapeHtml(title);

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>${heading}</title>

    <style>
      body {
        margin: 0;
        padding: 32px;
        background: #e9e9e6;
        color: #111;
        font: 14px system-ui, sans-serif;
      }

      h1 {
        margin: 0 0 24px;
        font-size: 22px;
      }

      h2 {
        margin: 0 0 10px;
        font-size: 15px;
      }

      section {
        margin-bottom: 28px;
      }

      .row {
        display: flex;
        gap: 16px;
        align-items: flex-start;
      }

      figure {
        margin: 0;
      }

      img,
      .empty {
        display: block;
        border-radius: 8px;
        box-shadow: 0 2px 10px rgb(0 0 0 / 0.18);
        background: #fff;
      }

      img {
        object-fit: cover;
        object-position: top;
      }

      .empty {
        display: grid;
        place-items: center;
        color: #777;
      }

      figcaption {
        margin-top: 6px;
        color: #555;
        font-size: 12px;
      }

      b {
        color: #c62828;
      }
    </style>
  </head>

  <body>
    <main>
      <h1>${heading}</h1>

${sections.join("\n\n")}
    </main>
  </body>
</html>
`;
}

export async function buildSheets(
  browser: Browser,
  plan: Plan,
  shots: Shot[],
  outDir: string,
): Promise<string[]> {
  const rows = [...Map.groupBy(shots, ({ screen }) => screen).values()];
  const sizes = new Map(plan.viewports);
  const rowWidth = plan.viewports.reduce((sum, [, size]) => sum + thumbnailWidth(size) + 16, 0);
  const total = Math.ceil(rows.length / plan.rowsPerSheet);
  const sheets: string[] = [];

  // An earlier run into the same folder can leave more sheets than this run writes.
  for (const entry of readdirSync(outDir, { withFileTypes: true })) {
    if (entry.isFile() && SHEET_FILE.test(entry.name)) rmSync(join(outDir, entry.name));
  }

  const page = await browser.newPage({ viewport: { width: rowWidth + 64, height: 800 } });

  try {
    for (let index = 0; index < total; index++) {
      const chunk = rows.slice(index * plan.rowsPerSheet, (index + 1) * plan.rowsPerSheet);
      const htmlFile = join(outDir, `sheet-${index + 1}.html`);
      const pngFile = join(outDir, `sheet-${index + 1}.png`);

      writeFileSync(htmlFile, renderSheet(`Screens ${index + 1}/${total}`, chunk, sizes));

      await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });
      await page.screenshot({ path: pngFile, fullPage: true });

      sheets.push(pngFile);
    }
  } finally {
    await page.close();
  }

  return sheets;
}
