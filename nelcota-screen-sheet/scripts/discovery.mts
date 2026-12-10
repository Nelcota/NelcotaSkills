import type { Browser, BrowserContextOptions } from "playwright";

const ignoredFile =
  /\.(?:avif|css|csv|gif|ico|jpeg|jpg|js|json|mjs|mp[34]|pdf|png|svg|txt|webm|webp|woff2?|xml|zip)$/i;
// A path segment, hash route segment or query value that names a session or destructive action.
const sessionAction =
  /(?:^|[-_.])(?:log[-_]?(?:out|off)|sign[-_]?(?:out|off)|destroy|delete|unsubscribe|deactivate)(?:[-_.]|$)/i;

function isSessionAction(url: URL): boolean {
  const [hashPath = "", hashQuery = ""] = url.hash.replace(/^#!?/, "").split("?");
  const parts = [
    ...url.pathname.split("/"),
    ...hashPath.split("/"),
    ...url.searchParams.values(),
    ...new URLSearchParams(hashQuery).values(),
  ];
  return parts.some((part) => sessionAction.test(part));
}

// Treats /settings and /settings/ as the same screen.
export function screenKey(url: URL): string {
  const key = new URL(url);
  if (key.pathname.length > 1) key.pathname = key.pathname.replace(/\/+$/, "") || "/";
  return key.href;
}

export function sameScreen(a: string, b: string): boolean {
  const first = URL.parse(a);
  const second = URL.parse(b);
  return first && second ? screenKey(first) === screenKey(second) : a === b;
}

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
  if (ignoredFile.test(url.pathname)) return;

  // Keep hash-router URLs and discard ordinary in-page anchors.
  if (!/^#!?\//.test(url.hash)) url.hash = "";
  if (isSessionAction(url)) return;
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
    // The root sitemap is optional, and so are the locations it redirects to.
    const optional = new Set([root.href]);
    let visited = 0;

    for (const href of queue) {
      if (visited === 25) {
        warnings.push("Sitemap discovery stopped at its 25-file limit.");
        break;
      }
      visited++;
      const isOptional = optional.has(href);

      try {
        const response = await context.request.get(href, { timeout: 5_000, maxRedirects: 0 });
        try {
          const status = response.status();
          if (status >= 300 && status < 400) {
            const target = URL.parse(response.headers().location ?? "", href);
            if (target && target.origin === base.origin && inApplication(target.pathname, basePath)) {
              if (isOptional) optional.add(target.href);
              queue.add(target.href);
            } else if (!isOptional) {
              warnings.push(`Sitemap redirected outside the application: ${href}`);
            }
            continue;
          }
          // Sign-in walls and missing files mean the app has no readable sitemap.
          if (isOptional && [401, 403, 404].includes(status)) continue;
          if (!response.ok()) {
            warnings.push(`Sitemap returned HTTP ${status}: ${href}`);
            continue;
          }

          const sitemap = await page.evaluate(parseSitemap, await response.text());
          if (!sitemap) {
            // Some SPA hosts serve their HTML shell for any path, including /sitemap.xml.
            if (!isOptional || !response.headers()["content-type"]?.includes("text/html")) {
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
