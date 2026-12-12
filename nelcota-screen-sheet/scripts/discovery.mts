import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Browser, BrowserContextOptions } from "playwright";

const ignoredFile =
  /\.(?:avif|css|csv|gif|ico|jpeg|jpg|js|json|mjs|mp[34]|pdf|png|svg|txt|webm|webp|woff2?|xml|zip)$/i;
// A sign-out word anywhere in a segment, as in logout.php, sign_out, log%20out or logoutAll.
const sessionWord = /^(?:log(?:out|off)|sign(?:out|off))$/;
// A destructive verb that starts a short segment, as in delete, delete-account or deleteAccount.
const destructiveVerb = /^(?:delete|destroy|deactivate|unsubscribe)$/;
// Query parameters that name the action a server handler performs.
const actionKeys = new Set(["action", "_method", "method", "do", "op", "cmd", "command", "task"]);

function words(segment: string): string[] {
  let text = segment;
  try {
    text = decodeURIComponent(segment);
  } catch {
    // A malformed escape keeps its literal text.
  }
  return text
    .replace(/([a-z\d])([A-Z])/g, "$1-$2")
    .toLowerCase()
    .replace(/(?<![a-z])(log|sign)[-_\s](out|off)(?![a-z])/g, "$1$2")
    .split(/[^a-z\d]+/)
    .filter(Boolean);
}

function namesAction(segment: string): boolean {
  // Path parameters such as ;jsessionid=... and a file extension do not change the action.
  const parts = words(segment.replace(/;.*$/s, "").replace(/\.[a-z\d]+$/i, ""));
  if (parts.some((part) => sessionWord.test(part))) return true;
  return parts.length <= 2 && destructiveVerb.test(parts[0] ?? "");
}

export function isSessionAction(url: URL): boolean {
  const [hashPath = "", hashQuery = ""] = url.hash.replace(/^#!?/, "").split("?");
  const actions = [...url.searchParams, ...new URLSearchParams(hashQuery)]
    .filter(([name]) => actionKeys.has(name.toLowerCase()))
    .map(([, value]) => value);
  return [...url.pathname.split("/"), ...hashPath.split("/"), ...actions].some(namesAction);
}

// Treats /settings, /settings/, /settings/index.html and /settings#intro as the same screen.
// A hash-router path such as /#/settings stays part of the key.
export function screenKey(url: URL): string {
  const key = new URL(url);
  if (!/^#!?\//.test(key.hash)) key.hash = "";
  key.pathname = key.pathname.replace(/\/index\.html$/i, "/");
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

// Chromium renders a file: directory as a listing, so a directory link stands for its index.html.
function fileDirectoryIndex(url: URL): URL | undefined {
  if (url.protocol !== "file:" || !url.pathname.endsWith("/")) return url;
  const index = new URL("index.html", url);
  index.search = url.search;
  index.hash = url.hash;
  return existsSync(fileURLToPath(index)) ? index : undefined;
}

// Returns an in-scope screen URL and whether discovery skips it as a session or destructive action.
export function screenTarget(
  value: string,
  base: URL,
  basePath = "",
  ignoreQueryParams: string[] = [],
): { url: URL; skipped: boolean } | undefined {
  const parsed = URL.parse(value, base);

  if (
    !parsed ||
    parsed.protocol !== base.protocol ||
    parsed.host !== base.host ||
    parsed.username ||
    parsed.password ||
    !inApplication(parsed.pathname, basePath)
  )
    return;
  if (parsed.protocol === "file:" && !parsed.pathname.startsWith(new URL(".", base).pathname))
    return;
  const url = fileDirectoryIndex(parsed);
  if (!url || ignoredFile.test(url.pathname)) return;

  // Keep hash-router URLs and discard ordinary in-page anchors.
  if (!/^#!?\//.test(url.hash)) url.hash = "";
  for (const name of new Set(url.searchParams.keys())) {
    if (
      ignoreQueryParams.some((rule) =>
        rule.endsWith("*") ? name.startsWith(rule.slice(0, -1)) : name === rule,
      )
    ) {
      url.searchParams.delete(name);
    }
  }
  return { url, skipped: isSessionAction(url) };
}

export function screenUrl(
  value: string,
  base: URL,
  basePath = "",
  ignoreQueryParams: string[] = [],
): URL | undefined {
  const target = screenTarget(value, base, basePath, ignoreQueryParams);
  return target && !target.skipped ? target.url : undefined;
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
  timeout: number,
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
        const response = await context.request.get(href, { timeout, maxRedirects: 0 });
        try {
          const status = response.status();
          if (status >= 300 && status < 400) {
            const target = URL.parse(response.headers().location ?? "", href);
            if (target && isSessionAction(target)) {
              // Requesting it with the plan's session could sign out or change data.
              warnings.push(
                `Sitemap redirected to a sign-out or destructive URL and was skipped: ${href}`,
              );
            } else if (
              target &&
              target.origin === base.origin &&
              inApplication(target.pathname, basePath)
            ) {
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
            if (
              !url ||
              url.origin !== base.origin ||
              url.username ||
              url.password ||
              !inApplication(url.pathname, basePath)
            )
              continue;

            if (sitemap.index) {
              if (isSessionAction(url)) {
                warnings.push(
                  `Sitemap index lists a sign-out or destructive URL, which was skipped: ${url.href}`,
                );
                continue;
              }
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
