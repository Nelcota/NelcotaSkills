import type { Browser, BrowserContextOptions } from "playwright";

const ignoredFile =
  /\.(?:avif|css|csv|gif|ico|jpeg|jpg|js|json|mjs|mp[34]|pdf|png|svg|txt|webm|webp|woff2?|xml|zip)$/i;
const sessionAction = /(?:^|\/)(?:log[-_]?out|sign[-_]?out)(?:\/|$)/i;

export function inApplication(path: string, basePath: string): boolean {
  return !basePath || path === basePath || path.startsWith(`${basePath}/`);
}

export function discoveryBasePath(base: URL, configured?: string): string {
  if (base.protocol === "file:") return "";
  return configured ?? (base.pathname.endsWith("/") ? base.pathname.replace(/\/+$/, "") : "");
}

export function screenUrl(value: string, base: URL, basePath = "", ignoreQueryParams: string[] = []): URL | undefined {
  const url = URL.parse(value, base);

  if (
    !url ||
    url.protocol !== base.protocol ||
    url.host !== base.host ||
    url.username ||
    url.password ||
    !inApplication(url.pathname, basePath)
  )
    return;
  if (url.protocol === "file:" && !url.pathname.startsWith(new URL(".", base).pathname)) return;
  if (ignoredFile.test(url.pathname) || sessionAction.test(url.pathname)) return;

  // Keep hash-router URLs and discard ordinary in-page anchors.
  if (!/^#!?\//.test(url.hash)) url.hash = "";
  if (sessionAction.test(url.hash.replace(/^#!?/, "").split("?")[0] ?? "")) return;
  for (const name of new Set(url.searchParams.keys())) {
    if (ignoreQueryParams.some((rule) => rule.endsWith("*") ? name.startsWith(rule.slice(0, -1)) : name === rule)) {
      url.searchParams.delete(name);
    }
  }
  return url;
}

function parseSitemap(xml: string) {
  const root = new DOMParser().parseFromString(xml, "application/xml").documentElement;
  const index = root.localName === "sitemapindex";
  if (!index && root.localName !== "urlset") return null;

  const locations = [...root.children].flatMap((entry) =>
    [...entry.children]
      .filter((child) => child.localName === "loc")
      .map((child) => child.textContent?.trim() ?? "")
      .filter(Boolean),
  );
  return { index, locations };
}

export async function sitemapScreens(
  browser: Browser,
  options: BrowserContextOptions,
  base: URL,
  basePath: string,
  add: (location: string) => void,
  warnings: string[],
) {
  if (base.protocol === "file:") return;
  const context = await browser.newContext(options);

  try {
    const page = await context.newPage();
    const root = new URL(`${basePath}/sitemap.xml`, base);
    const queue = new Set([root.href]);
    let visited = 0;

    for (const href of queue) {
      if (visited === 25) {
        warnings.push("Sitemap discovery stopped at its 25-file limit.");
        break;
      }
      visited++;

      try {
        const response = await context.request.get(href, { timeout: 5_000, maxRedirects: 0 });
        try {
          if (href === root.href && response.status() === 404) continue;
          if (!response.ok()) {
            warnings.push(`Sitemap returned HTTP ${response.status()}: ${href}`);
            continue;
          }

          const sitemap = await page.evaluate(parseSitemap, await response.text());
          if (!sitemap) {
            // Some SPA hosts serve their HTML shell for any path, including /sitemap.xml.
            if (href !== root.href || !response.headers()["content-type"]?.includes("text/html")) {
              warnings.push(`Invalid XML sitemap: ${href}`);
            }
            continue;
          }

          for (const location of sitemap.locations) {
            const url = URL.parse(location, href);
            if (!url || url.origin !== base.origin || url.username || url.password ||
                !inApplication(url.pathname, basePath)) continue;

            if (sitemap.index) {
              queue.add(url.href);
              continue;
            }

            add(url.href);
          }
        } finally {
          await response.dispose();
        }
      } catch {
        warnings.push(`Could not read sitemap: ${href}`);
      }
    }
  } finally {
    await context.close();
  }
}
