# Run the Screen Sheet in Chromium

The script runs directly on Node.js 26 and was verified with Playwright 1.65.2. Use the project's Playwright installation. If Playwright is installed elsewhere, set `PW_DIR` to the directory containing `node_modules/playwright`. Set `CHROMIUM_PATH` to use an existing Chromium executable.

Run this PowerShell example from the NelcotaSkills root.

```powershell
$env:PW_DIR = Join-Path ([IO.Path]::GetTempPath()) 'nelcota-sheet-pw'
npm.cmd install --prefix $env:PW_DIR playwright@1.65.2
node (Join-Path $env:PW_DIR 'node_modules/playwright/cli.js') install chromium
$site = Join-Path ([IO.Path]::GetTempPath()) ('nelcota-sheet-' + [Guid]::NewGuid().ToString('N'))
node ./nelcota-screen-sheet/examples/site.mts $site
$base = [Uri]::new($site + '/').AbsoluteUri
node ./nelcota-screen-sheet/scripts/sheet.mts $base ./nelcota-screen-sheet/examples/site.json (Join-Path $site 'out') --allow-actions
```

The same steps in Bash:

```bash
export PW_DIR="${TMPDIR:-/tmp}/nelcota-sheet-pw"
npm install --prefix "$PW_DIR" playwright@1.65.2
node "$PW_DIR/node_modules/playwright/cli.js" install chromium
site="$(mktemp -d)"
node ./nelcota-screen-sheet/examples/site.mts "$site"
base="$(node -p 'require("node:url").pathToFileURL(process.argv[1]).href + "/"' "$site")"
node ./nelcota-screen-sheet/scripts/sheet.mts "$base" ./nelcota-screen-sheet/examples/site.json "$site/out" --allow-actions
```

The example reports overflow on the Plans screen at phone width, on purpose, so the command exits with code `1`. The command takes a base URL (HTTP, HTTPS or `file:`), a JSON plan path or `-` for automatic discovery, and an output folder. Automatic discovery from a `file:` directory starts at its `index.html` and fails when the directory has none. A discovered link to a `file:` directory opens its `index.html` and is dropped when the directory has none. For a personal installation, find the script and examples in the directory containing `SKILL.md`.

## Routes from project files

For HTTP and HTTPS, automatic discovery also scans the project in the current directory. Invoke the script by its absolute path when running from the app directory. Use `--project-root <dir>` to select an app in a different directory, such as a monorepo package. This flag selects the source scan root. Playwright still resolves from the current directory or `PW_DIR`. Identification uses the app's `package.json`. The scanner reads file names and build metadata without executing project code.

| Framework | Standard locations |
| --- | --- |
| Next.js | App Router `app/` or `src/app/` and Pages Router `pages/` or `src/pages/` |
| SvelteKit | `src/routes/` |
| Nuxt | Page components in `app/pages/` or `pages/` |
| Astro | Page files in `src/pages/` |

Static page URLs are added to the same queue as links and sitemap entries. Routes conventionally used for APIs, private files, or error pages are excluded. Apps with custom route directories or route registration in code may need a plan to cover those URLs.

A rest parameter follows the framework. In SvelteKit, Astro and Nuxt, `[...rest]` can match no segments, so `/a/b` covers `/a/[...rest]/b` and `/` covers a root `[...rest]`. In Next.js, `[...slug]` needs at least one segment and `[[...slug]]` can match none. When the scan detects none of these frameworks, or more than one, `[...rest]` needs at least one segment.

### Dynamic pages

During capture, discovery reads same-origin JSON from the GET requests the app already makes through Fetch or XHR. It follows concrete `url`, `href`, `path`, or `permalink` fields that match dynamic page patterns in the source. For a collection request whose path matches the page prefix, it can also read the named parameter from collection records. For example, `/api/v1/products` can supply `slug` for `/products/[slug]`. A SvelteKit matcher such as `/products/[id=integer]` reads `id`. Discovery scans up to 100 completed JSON responses per visit and gives priority to matching collections. A response count or size limit produces a warning and exit code `1` while preserving the captures that succeeded.

For server-only records, the app can expose `GET /.well-known/screen-sheet.json` with a JSON object containing a `urls` array. Generate those URLs from records the active session can access. The skill reads this optional endpoint using the capture session and queues only same-origin URLs that match source route patterns. Routes with no observable URL or corresponding record remain unresolved.

When a build is available, automatic discovery also reads concrete URLs from Next.js `.next/prerender-manifest.json`, or matches generated HTML paths in Astro `dist/`, Nuxt `.output/public/`, and SvelteKit `.svelte-kit/output/prerendered/pages/` against source route patterns. Use the build that matches the running app. For exported HTML the app or host should serve clean URLs such as `/products/coffee-mug`. Next.js can generate product URLs from application data using [`generateStaticParams`](https://nextjs.org/docs/app/api-reference/functions/generate-static-params).

## Plan

```json
{
  "discover": true,
  "viewports": { "mobile": [390, 844], "tablet": [768, 1024], "desktop": [1440, 900] },
  "locale": "pt-BR",
  "storageState": "/absolute/path/to/temporary/screen-sheet-state.json",
  "rowsPerSheet": 5,
  "screens": [
    { "label": "Sign in", "path": "/sign-in" },
    { "label": "Sign in with errors", "path": "/sign-in", "click": "button[type=submit]" },
    { "label": "Not found", "path": "/missing", "expectStatus": 404 },
    { "label": "Pricing", "path": "/pricing", "fullPage": true }
  ]
}
```

Keys outside those listed below make the plan invalid, including misspellings such as `expectstatus`.

- `screens` lists explicit routes and states. Each unique `label` names the row and screenshots. Screenshot names keep letters from every script, drop accents from Latin letters and end long names with a short hash. Labels with the same file name, such as `Café` and `Cafe`, get numbered files. `path` is resolved against the base URL.
- `discover` defaults to `true` when `screens` is empty or omitted. Set it to `true` alongside explicit screens to add discovered URLs from the entry page, the sitemap, and internal links rendered at each viewport. Discovery keeps same-origin URLs and hash-router paths such as `/#/settings`, skips ordinary fragment anchors, and avoids links marked as downloads. It also skips URLs that name a session or destructive action. A path or hash route segment is skipped when it contains a sign-out word, such as `logout.php`, `sign_off`, `log%20out` or `logoutAll`, or when it is `delete`, `destroy`, `deactivate` or `unsubscribe` alone or followed by one word, such as `delete-account` or `deleteAccount`. Segments are percent-decoded before the check, so `/%64elete` is skipped. A path parameter such as `;jsessionid=...` does not change the check. Query values are checked only for action parameters such as `action` and `_method`, as in `?action=logout`. A segment such as `how-to-delete-files` and a search such as `?q=delete` are kept. Skipped URLs are listed under `discovery.skipped` with their origins. A skipped route from project source or build output leaves coverage incomplete. Add the URL as an explicit screen to capture it. File URLs stay under the starting directory. Discovery follows links by visiting their URLs with the plan's session and does not click buttons. Any other same-origin link is requested with GET, including links whose server handler changes data, so run discovery against a local or test environment with a disposable session. The filter checks the requested URL, not a server redirect. A capture that ends at a sign-out or destructive URL reports it as an issue, because later captures may have lost the session. `/settings`, `/settings/`, `/settings/index.html` and `/settings#intro` count as one screen, and a redirect or script that only adds or removes the trailing slash, `index.html` or an in-page anchor reaches the expected destination. Hash-router paths such as `/#/settings` stay distinct.
- `basePath` scopes HTTP discovery to the application's URL prefix, such as `/app`. When omitted, a base URL ending in a slash such as `https://example.test/app/` supplies that prefix. Set `"basePath": "/"` to discover across the origin. The prefix is applied to source and build paths and to the locations of `sitemap.xml` and the optional route index. Explicit screen paths still resolve against the supplied base URL.
- `ignoreQueryParams` removes named parameters from discovered URLs before they enter the queue. A trailing `*` matches a name prefix. The default `["utm_*"]` removes tracking variants while leaving query parameters such as filters and page numbers available for discovery. Pass `[]` to retain all parameters. Explicit screen paths retain their original query.
- `maxDiscoveredScreens` defaults to 100 and accepts values from 1 through 1000. Reaching the limit is reported. XML sitemap discovery starts at `/sitemap.xml` and follows up to 25 same-origin sitemap files, including index entries and redirects within the application. A root sitemap that is missing, requires sign-in (401 or 403), redirects outside the application, or returns the app's HTML shell is treated as absent without a warning.
- `viewports` maps a name to `[width, height]` in CSS pixels, from 200 to 4000. It defaults to the three sizes above.
- `click` requires exactly one match after the page settles. Multiple matches fail the capture. It requires `--allow-actions`.
- `waitFor` accepts a selector string for visibility or an object for a more specific state. For example, `{"selector":"#status","text":"Ready","attribute":{"name":"data-state","value":"done"}}` waits for a visible element whose text and attribute value both match. Text comparison normalizes whitespace. Use `{"selector":"#spinner","state":"hidden"}` to wait until the indicator is hidden or removed. A string or a visible-state object must match exactly one element. A hidden-state object waits until no match is visible. The wait lasts up to 10 seconds.
- `fullPage` captures the whole scrolling page instead of the viewport. The sheet shows the top of the screenshot at the common thumbnail height and links to the whole image.
- `expectStatus` is the HTTP status of the document shown in the screenshot, including navigation triggered by a planned click. A URL change within the same document retains that document's HTTP status. By default any status of 400 or above is an issue.
- `expectPath` sets the expected URL after a redirect or planned interaction. It is resolved against the base URL, like `path`. For example, a signed-out screen with `"path": "/private"` can set `"expectPath": "/login"` when login itself is the state the plan intends to capture.
- `storageState` points to a saved Playwright session for signed-in screens. Keep the file in a private temporary directory outside the project. Use its absolute path so the same plan works from different working directories. Relative paths resolve from the runner's working directory. `locale` and `colorScheme` (`light` or `dark`) apply to every screen. Capture each color scheme the product supports with its own plan.
- `rowsPerSheet` sets how many screens go on one sheet, from 1 to 20. It defaults to 5.
- `navigationTimeout` sets how long each page load, sitemap file and route index request may take, in milliseconds from 1000 to 300000. It defaults to 30000. Raise it for development servers that compile a route on its first request.

Every page loads with reduced motion. Each screenshot waits for fonts, two animation frames and up to 3 seconds of network idle, then disables animations and hides the text caret.

## Report

The script writes one PNG per captured screen and size, one `sheet-N.html` and `sheet-N.png` per group of rows, and JSON to standard output with `sheets` and `shots`. Each run removes `sheet-N` files left in the output folder and overwrites screenshots with the same names, so write each run to a new folder to keep an earlier one for comparison. A shot includes `finalUrl` when navigation or an action ended at a different URL. Discovery reports its URL count, limit status, warnings, and `skipped` URLs with their origins. Discovered screens are labeled `Route` followed by the decoded path, relative to the starting directory for `file:` URLs. `discovery.source` reports recognized frameworks and parameterized patterns. `added` counts URLs queued from source and build output, `generated` counts the build subset, `runtime` counts URLs queued from live responses or the route index, and `unresolved` lists patterns with no matching successful capture. Each shot has a `status`:

- `ok`: captured with no issue.
- `issues`: captured, and `issues` lists horizontal overflow, an unexpected HTTP status, console errors or page errors. `overflow` gives the page width, the content width and up to three of the innermost elements that cross the right edge, furthest first. Fixed-position elements and their content are left out, and content clipped or scrolled by an ancestor is represented by that ancestor.
- `skipped`: the screen needs `--allow-actions`.
- `failed`: navigation, a click or a wait failed. `issues` holds the reason.

The report's `coverage` property points to `coverage.json`. It records every queued screen and viewport, the requested and final URL, the screenshot path, the result, and reasons for missing captures. Origins describe how the URL was found, such as `plan`, `entry`, `link`, `sitemap`, `source`, `build`, `runtime`, or `index`. Interaction states are attributed to the plan. Discovery limits, skipped URLs and unresolved patterns are recorded alongside the screen list.

Pass `--require-coverage` to make missing screens, skipped project routes or unverified patterns fail the run. A screenshot taken at an unexpected destination or HTTP status is kept as evidence and leaves the requested screen missing. An expected error page counts as captured. For overlapping Next.js, SvelteKit, Astro or Nuxt patterns, a concrete capture credits the route the framework would render, such as `/[lang]` rather than `/[lang]/[...rest]` for `/en`. If precedence is unknown or tied, the report records the path and candidate patterns under `ambiguous`. Use the project's route inventory to verify the remaining records and role-specific states.

Exit code `1` means a shot has `issues` or `failed`, discovery reported a warning or reached its screen limit, or the optional coverage requirement was not met. Exit code `2` means the plan is invalid or the run failed. Review the images for clipping, overlapping, and misalignment.
