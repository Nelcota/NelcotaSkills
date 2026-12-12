import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

function parseArgs(args: string[]) {
  const referenceOnly = args[0] === "--reference";
  if (referenceOnly) args.shift();
  const [output] = args;
  if (args.length !== 1 || !output || output.startsWith("--")) {
    console.error("usage: node react-toolbar.mts [--reference] <output.html>");
    process.exit(2);
  }
  return { output, referenceOnly };
}

const cli = import.meta.main ? parseArgs(process.argv.slice(2)) : undefined;

function reactRequire() {
  const directory = process.env.REACT_DIR;
  if (directory) return createRequire(join(resolve(directory), "package.json"));

  const local = createRequire(import.meta.url);
  try {
    local.resolve("react");
    local.resolve("react-dom/server");
    return local;
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "MODULE_NOT_FOUND")
      throw error;
    return createRequire(join(process.cwd(), "package.json"));
  }
}

const require = reactRequire();
const { createElement: h }: typeof import("react") = require("react");
const { renderToStaticMarkup }: typeof import("react-dom/server") = require("react-dom/server");

type ActionState = "ready" | "disabled" | "loading";
type ButtonProps = {
  label: string;
  intent?: "primary" | "secondary";
  size?: "regular" | "compact";
  state?: ActionState;
  className?: string;
};

function Button({
  label,
  intent = "primary",
  size = "regular",
  state = "ready",
  className = "",
}: ButtonProps) {
  const busy = state === "loading";

  return h(
    "button",
    {
      type: "button",
      className: `button ${className}`.trim(),
      "data-intent": intent,
      "data-size": size,
      "aria-busy": busy || undefined,
      disabled: state !== "ready",
    },
    busy ? "Exporting…" : label,
  );
}

function ExportAction({ state, fixed }: { state: ActionState; fixed: boolean }) {
  return h(Button, {
    label: "Export",
    state,
    intent: fixed ? "secondary" : "primary",
    size: fixed ? "compact" : "regular",
    className: fixed ? "" : "screen-export",
  });
}

function Example({ state, fixed }: { state: ActionState; fixed: boolean }) {
  const phase = fixed ? "after" : "before";
  const label = `${phase}-${state}`;

  return h(
    "section",
    { "aria-labelledby": label },
    h("h2", { id: label }, `${fixed ? "After" : "Before"} · ${state}`),
    h(
      "div",
      { className: "toolbar", "data-example": label },
      h(Button, { label: "Apply filters" }),
      h(ExportAction, { state, fixed }),
    ),
  );
}

function VariantComparison({
  theme,
  width,
  state,
}: {
  theme: "light" | "dark";
  width: "narrow" | "wide";
  state: "ready" | "loading";
}) {
  const id = `compare-${theme}-${width}-${state}`;

  return h(
    "section",
    {
      className: "variant-comparison",
      "aria-labelledby": id,

      "data-audit-theme": theme,
      "data-audit-width": width,
      "data-audit-case": id,
    },
    h("h3", { id }, `${theme} · ${width} · ${state}`),
    h(
      "div",
      { className: "comparison-actions" },
      h(
        "div",
        { className: "comparison-reference" },
        h("p", null, "Shared Button"),
        h(Button, { label: "Export", intent: "secondary", size: "compact", state }),
      ),

      h(
        "div",
        { className: "comparison-subject" },
        h("p", null, "Screen wrapper"),
        h(ExportAction, { state, fixed: true }),
      ),
    ),
  );
}

const sharedStyles = `
@layer theme, components, screen;
@layer theme {
  :root {
    --space-2: 8px;
    --space-3: 12px;
    --space-4: 16px;
    --toolbar-action-gap: var(--space-3);
    --button-compact-inset: var(--space-3);
    --button-regular-inset: var(--space-4);
    --button-block-inset: var(--space-2);
    --action-primary-bg: #214784;
    --action-primary-fg: #fff;
    --action-secondary-bg: #e6eef8;
    --action-secondary-fg: #172943;
  }
}
@layer components {
  body { margin: 0; font: 1rem system-ui; color: #182535; background: #f3f6fa; }
  main { max-width: 800px; margin: auto; padding: 24px; }
  section { padding: 16px; background: #fff; border: 1px solid #d1dbe7; border-radius: 8px; }
  h1 { margin-top: 0; }
  h2 { margin: 0 0 12px; font-size: 1rem; }
  .examples { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .toolbar { display: flex; flex-wrap: wrap; gap: var(--toolbar-action-gap); }
  .button {
    padding: var(--button-block-inset) var(--button-regular-inset);
    min-height: 40px;
    border: 1px solid transparent;
    border-radius: 6px;
    color: var(--action-primary-fg);
    background: var(--action-primary-bg);
    font: inherit;
  }
  .button[data-size="compact"] { padding-inline: var(--button-compact-inset); }
  .button[data-intent="secondary"] {
    color: var(--action-secondary-fg);
    background: var(--action-secondary-bg);
  }
  .button:disabled { opacity: 0.6; }
  .button[aria-busy="true"] { border-style: dashed; }
  .variant-comparisons { display: grid; gap: var(--space-4); margin-block-start: var(--space-4); }
  .variant-comparison[data-audit-theme="dark"] {
    --action-secondary-bg: #2c4568;
    --action-secondary-fg: #fafcff;
    color: var(--action-secondary-fg);
    background: #182535;
  }
  .comparison-actions {
    container: variant-audit / inline-size;
    inline-size: min(100%, 320px);
    display: flex;
    flex-wrap: wrap;
    gap: var(--toolbar-action-gap);
  }
  [data-audit-width="wide"] .comparison-actions { inline-size: min(100%, 400px); }
  .comparison-actions p { margin-block: 0 var(--space-2); }
  @media (max-width: 640px) { .examples { grid-template-columns: minmax(0, 1fr); } }
}
`;

const screenStyles = `
@layer screen {
  .screen-export { padding-inline: 12px; }

  /* Intentional deviation visible only in the combined condition. */
  @media (640px <= width < 700px) {
    @container variant-audit (inline-size <= 320px) {
      [data-audit-theme="dark"] .comparison-subject .button[aria-busy="true"] {
        padding-inline: 24px;
        background: var(--action-primary-bg);
      }
    }
  }
}
`;

export function renderToolbarAudit({ referenceOnly = false } = {}): string {
  const title = referenceOnly ? "Export action · shared styles only" : "Export action audit";
  const states: ActionState[] = ["ready", "disabled", "loading"];
  const examples = states.flatMap((state) => [
    h(Example, { key: `before-${state}`, state, fixed: false }),
    h(Example, { key: `after-${state}`, state, fixed: true }),
  ]);

  return (
    "<!doctype html>" +
    renderToStaticMarkup(
      h(
        "html",
        { lang: "en" },
        h(
          "head",
          null,
          h("meta", { charSet: "utf-8" }),
          h("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }),
          h("title", null, title),
          h("style", null, sharedStyles),
          referenceOnly ? null : h("style", null, screenStyles),
        ),

        h(
          "body",
          null,
          h(
            "main",
            null,
            h("h1", null, title),
            referenceOnly ? null : h("div", { className: "examples" }, examples),

            h(
              "div",
              {
                className: "variant-comparisons",
                role: "region",
                "aria-labelledby": "rendered-variants",
              },
              h("h2", { id: "rendered-variants" }, "Rendered variant comparison"),
              h(VariantComparison, { theme: "dark", width: "narrow", state: "loading" }),
              h(VariantComparison, { theme: "light", width: "narrow", state: "loading" }),
              h(VariantComparison, { theme: "dark", width: "wide", state: "loading" }),
              h(VariantComparison, { theme: "dark", width: "narrow", state: "ready" }),
            ),
          ),
        ),
      ),
    )
  );
}

if (cli) {
  writeFileSync(cli.output, renderToolbarAudit({ referenceOnly: cli.referenceOnly }));
}
