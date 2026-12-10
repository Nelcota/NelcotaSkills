import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const page = (title: string, body: string) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  body { margin: 0; font: 16px system-ui, sans-serif; color: #111; background: #f2f2f0; }
  main { display: grid; gap: 16px; max-width: 360px; margin: 64px auto; padding: 0 16px; }
  button { height: 44px; border: 0; border-radius: 10px; background: #111; color: #fff; font: inherit; }
  .error { min-height: 20px; color: #c62828; font-size: 14px; }
  .plans { display: grid; grid-template-columns: repeat(3, 160px); gap: 16px; }
  .plans div { height: 120px; border-radius: 12px; background: #fff; }
</style>
<main>${body}</main>
</html>
`;

// Three small screens: one that fits everywhere, one that is too wide for a phone,
// and one whose error state only appears after a click.
export function renderSite(): Record<string, string> {
  return {
    "index.html": page("Home", "<h1>Welcome back</h1><p>Sign in to see your sales.</p>"),
    "plans.html": page(
      "Plans",
      '<h1>Plans</h1><div class="plans" id="plans"><div></div><div></div><div></div></div>',
    ),
    "form.html": page(
      "Form",
      `<h1>Sign in</h1>
<p class="error" id="error"></p>
<button id="submit" type="button" onclick="const error = document.getElementById('error'); if (error === null) return; error.textContent = 'Enter your email'">
  Sign in
</button>`,
    ),
  };
}

export function writeSite(folder: string) {
  mkdirSync(folder, { recursive: true });

  for (const [name, html] of Object.entries(renderSite())) {
    writeFileSync(join(folder, name), html);
  }
}

if (import.meta.main) {
  const output = process.argv[2];

  if (!output) {
    console.error("usage: node site.mts <output-folder>");
    process.exit(2);
  }
  writeSite(output);
}
