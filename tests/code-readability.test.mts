import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

type Range = [number, number];
type AstNode = { type: string; range: Range; [key: string]: unknown };
type Fix = { range: Range; text: string };
type Report = { node: AstNode; messageId: string; fix: (fixer: Fixer) => Fix };
type Fixer = { replaceTextRange: (range: Range, text: string) => Fix };
type Visitor = { JSXElement: (node: AstNode) => void };
type Rule = {
  meta: { fixable: string; messages: Record<string, string> };
  create: (context: {
    options: unknown[];
    sourceCode: { text: string };
    report: (report: Report) => void;
  }) => Visitor;
};
type Plugin = { meta: { name: string }; rules: Record<string, Rule> };

// The asset is plain JavaScript for Oxlint, so load it without a static type import.
const pluginUrl = new URL(
  "../nelcota-code-readability/assets/oxlint-jsx-spacing.mjs",
  import.meta.url,
);
const { default: plugin } = (await import(pluginUrl.href)) as { default: Plugin };
const rule =
  plugin.rules["jsx-group-spacing"] ?? assert.fail("The plugin exports jsx-group-spacing.");

type Child =
  | { kind: "element"; name: string }
  | { kind: "fragment" }
  | { kind: "logical"; operator: "&&" | "||" | "??" }
  | { kind: "ternary" }
  | { kind: "nested ternary" }
  | { kind: "logical ternary" }
  | { kind: "wrapped"; wrapper: Wrapper }
  | { kind: "map" }
  | { kind: "comment" }
  | { kind: "prose"; value: string };

type Wrapper =
  | "ParenthesizedExpression"
  | "TSAsExpression"
  | "TSSatisfiesExpression"
  | "TSNonNullExpression";

const wrappedSources: Record<Wrapper, string> = {
  ParenthesizedExpression: "{(a && <B />)}",
  TSAsExpression: "{a && (<B /> as any)}",
  TSSatisfiesExpression: "{a ? (<B /> satisfies object) : null}",
  TSNonNullExpression: "{a && (<B />)!}",
};

const element = (name: string): Child => ({ kind: "element", name });

function tagNode(name: string, start: number): AstNode {
  const parts = name.split(".");
  let node: AstNode = {
    type: "JSXIdentifier",
    name: parts[0],
    range: [start, start + (parts[0]?.length ?? 0)],
  };

  for (const part of parts.slice(1)) {
    const end = node.range[1] + 1 + part.length;
    const property = { type: "JSXIdentifier", name: part, range: [end - part.length, end] };
    node = { type: "JSXMemberExpression", object: node, property, range: [start, end] };
  }

  return node;
}

function jsxElement(name: string, start: number, children: AstNode[], source: string): AstNode {
  return {
    type: "JSXElement",
    openingElement: { name: tagNode(name, start + 1) },
    children,
    range: [start, start + source.length],
  };
}

function childNode(child: Child, start: number): { source: string; node: AstNode } {
  const inner = (offset: number) => jsxElement("B", start + offset, [], "<B />");

  switch (child.kind) {
    case "element": {
      const source = `<${child.name} />`;
      return { source, node: jsxElement(child.name, start, [], source) };
    }
    case "fragment":
      return {
        source: "<>x</>",
        node: { type: "JSXFragment", children: [], range: [start, start + 6] },
      };
    case "logical": {
      const source = `{a ${child.operator} <B />}`;
      const right = inner(source.indexOf("<"));
      const expression = { type: "LogicalExpression", operator: child.operator, right };
      return container(source, start, expression);
    }
    case "ternary": {
      const source = "{a ? <B /> : null}";
      const expression = {
        type: "ConditionalExpression",
        consequent: inner(source.indexOf("<")),
        alternate: { type: "Literal", value: null },
      };
      return container(source, start, expression);
    }
    case "nested ternary": {
      const source = "{a ? (b ? <B /> : null) : null}";
      const expression = {
        type: "ConditionalExpression",
        consequent: {
          type: "ConditionalExpression",
          consequent: inner(source.indexOf("<")),
          alternate: { type: "Literal", value: null },
        },
        alternate: { type: "Literal", value: null },
      };
      return container(source, start, expression);
    }
    case "logical ternary": {
      const source = "{a && (b ? <B /> : null)}";
      const right = {
        type: "ConditionalExpression",
        consequent: inner(source.indexOf("<")),
        alternate: { type: "Literal", value: null },
      };
      return container(source, start, { type: "LogicalExpression", operator: "&&", right });
    }
    case "wrapped": {
      const source = wrappedSources[child.wrapper];
      const jsx = inner(source.indexOf("<"));
      const wrap = (expression: object) => ({ type: child.wrapper, expression });

      // Parentheses wrap the whole condition. Type wrappers sit around the rendered JSX.
      if (child.wrapper === "ParenthesizedExpression") {
        return container(source, start, wrap({ type: "LogicalExpression", right: jsx }));
      }
      if (child.wrapper === "TSSatisfiesExpression") {
        const alternate = { type: "Literal", value: null };
        const expression = { type: "ConditionalExpression", consequent: wrap(jsx), alternate };
        return container(source, start, expression);
      }

      return container(source, start, { type: "LogicalExpression", right: wrap(jsx) });
    }
    case "map":
      return container("{items.map(render)}", start, { type: "CallExpression" });
    case "comment":
      return container("{/* note */}", start, { type: "JSXEmptyExpression" });
    case "prose": {
      const range: Range = [start, start + child.value.length];
      return { source: child.value, node: { type: "JSXText", value: child.value, range } };
    }
  }
}

function container(source: string, start: number, expression: object) {
  const range: Range = [start, start + source.length];
  return { source, node: { type: "JSXExpressionContainer", expression, range } };
}

// Builds `<Parent>` with the given children. A string part is whitespace JSX text between children.
function build(parent: string, parts: Array<Child | string>) {
  let text = `<${parent}>`;
  const children: AstNode[] = [];

  for (const part of parts) {
    const start = text.length;
    if (typeof part === "string") {
      children.push({ type: "JSXText", value: part, range: [start, start + part.length] });
      text += part;
      continue;
    }

    const { source, node } = childNode(part, start);
    children.push(node);
    text += source;
  }

  text += `</${parent}>`;
  return { text, root: jsxElement(parent, 0, children, text) };
}

function lint(parent: string, parts: Array<Child | string>, options: Record<string, string[]>) {
  const { text, root } = build(parent, parts);
  const reports: Report[] = [];
  const visitor = rule.create({
    options: [options],
    sourceCode: { text },
    report: (report) => reports.push(report),
  });

  visitor.JSXElement(root);

  const fixer: Fixer = { replaceTextRange: (range, replacement) => ({ range, text: replacement }) };
  const fixes = reports.map((report) => report.fix(fixer)).sort((a, b) => b.range[0] - a.range[0]);
  let fixed = text;
  for (const fix of fixes) {
    fixed = fixed.slice(0, fix.range[0]) + fix.text + fixed.slice(fix.range[1]);
  }

  return { reports, fixed };
}

const authForm = { AuthForm: ["$conditional", "AuthButton"] };
const authChildren = (gap: string) => [
  gap,
  element("form.Field"),
  gap,
  { kind: "logical", operator: "&&" } as const,
  gap,
  element("AuthButton"),
  gap,
];

test("exposes a whitespace-only fixable rule under the documented plugin name", () => {
  assert.equal(plugin.meta.name, "nelcota-readability");
  assert.equal(rule.meta.fixable, "whitespace");
  assert.equal(rule.meta.messages.separate, "Leave a blank line before this JSX group.");
});

test("reports configured groups and fixes them to the already grouped layout", () => {
  const { reports, fixed } = lint("AuthForm", authChildren("\n  "), authForm);

  assert.deepEqual(
    reports.map((report) => report.node.type),
    ["JSXExpressionContainer", "JSXElement"],
  );

  const groupedParts = authChildren("\n\n  ");
  groupedParts[0] = "\n  ";
  groupedParts[groupedParts.length - 1] = "\n  ";
  assert.equal(fixed, build("AuthForm", groupedParts).text);

  const secondPass = lint("AuthForm", groupedParts, authForm);
  assert.equal(secondPass.reports.length, 0);
});

test("keeps CRLF line endings in the fix", () => {
  const { reports, fixed } = lint("AuthForm", authChildren("\r\n  "), authForm);

  assert.equal(reports.length, 2);
  assert.ok(fixed.includes("<form.Field />\r\n\r\n  {a && <B />}\r\n\r\n  <AuthButton />"));
  assert.ok(!/[^\r]\n/.test(fixed));
});

test("recognizes fragments, every logical operator, and nested conditions that render JSX", () => {
  const options = { Panel: ["$fragment", "$conditional"] };
  const parts: Array<Child | string> = [
    element("Title"),
    "\n",
    { kind: "fragment" },
    "\n",
    { kind: "logical", operator: "||" },
    "\n",
    { kind: "logical", operator: "??" },
    "\n",
    { kind: "ternary" },
    "\n",
    { kind: "nested ternary" },
    "\n",
    { kind: "logical ternary" },
  ];

  assert.equal(lint("Panel", parts, options).reports.length, 6);
});

test("looks through parentheses and TypeScript wrappers around conditional JSX", () => {
  const wrappers = Object.keys(wrappedSources) as Wrapper[];
  const parts = wrappers.flatMap((wrapper): Array<Child | string> => [
    "\n",
    { kind: "wrapped", wrapper },
  ]);

  const { reports } = lint("Panel", [element("Title"), ...parts], { Panel: ["$conditional"] });
  assert.equal(reports.length, wrappers.length);
});

test("matches member-expression parents by their full tag name", () => {
  const parts = ["\n", element("Input"), "\n", element("Help"), "\n"];

  assert.equal(lint("form.Field", parts, { "form.Field": ["Help"] }).reports.length, 1);
  assert.equal(lint("Field", parts, { "form.Field": ["Help"] }).reports.length, 0);
});

test("skips first children, same-line siblings, comments, prose, and other expressions", () => {
  const options = { Stack: ["Action"] };
  const cases: Array<Array<Child | string>> = [
    ["\n", element("Action"), "\n"],
    [element("Label"), " ", element("Action")],
    [{ kind: "comment" }, "\n", element("Action")],
    [{ kind: "prose", value: "Read this\n" }, element("Action")],
    [{ kind: "map" }, "\n", element("Action")],
    [element("Label"), "\n", element("Other")],
  ];

  for (const parts of cases) {
    assert.equal(lint("Stack", parts, options).reports.length, 0, JSON.stringify(parts));
  }
});

const referencesUrl = new URL("../nelcota-code-readability/references/", import.meta.url);

// Code blocks from a reference file. `label` is the `Before` or `After` line right above the block,
// or an empty string when the block has none.
function codeBlocks(name: string) {
  const markdown = readFileSync(new URL(name, referencesUrl), "utf8").split(/\r?\n/);
  const blocks: Array<{ heading: string; label: string; lang: string; code: string }> = [];
  let heading = "";
  let label = "";

  for (let index = 0; index < markdown.length; index++) {
    const line = markdown[index] ?? "";
    if (line.startsWith("## ")) heading = line.slice(3);
    if (line === "Before" || line === "After") label = line;

    const fence = /^```(\w+)$/.exec(line);
    if (!fence) continue;

    const body: string[] = [];
    while (markdown[++index] !== "```") body.push(markdown[index] ?? "");
    blocks.push({ heading, label, lang: fence[1] ?? "", code: body.join("\n") });
    label = "";
  }

  return blocks;
}

// Snippets that start inside a function, such as `return (`, are wrapped in one.
function asModule(code: string) {
  const topLevel = code.split("\n").filter((line) => !/^\s/.test(line));
  const isModule =
    /^(import|type|export|function) /.test(code) &&
    !topLevel.some((line) => line.startsWith("return "));
  if (isModule) return `${code}\n`;

  const body = code.startsWith("<") ? `${code};` : code;
  return `export function View() {\n${body.replace(/^(?=.)/gm, "  ")}\n}\n`;
}

// The repository depends on neither Oxlint nor Oxfmt. Set OXLINT_BIN or OXFMT_BIN to the package's
// `bin/oxlint` or `bin/oxfmt` script, or install the package where Node can resolve it, to also
// run these checks through the real tools.
function findBin(name: "oxlint" | "oxfmt", env: string | undefined) {
  if (env) return env;

  try {
    const packageJson = createRequire(import.meta.url).resolve(`${name}/package.json`);
    return join(dirname(packageJson), "bin", name);
  } catch {
    return undefined;
  }
}

const oxlint = findBin("oxlint", process.env.OXLINT_BIN);
const oxfmt = findBin("oxfmt", process.env.OXFMT_BIN);
const skipOxlint = oxlint ? false : "Oxlint is not installed. Set OXLINT_BIN to run this test.";
const skipOxfmt = oxfmt ? false : "Oxfmt is not installed. Set OXFMT_BIN to run this test.";

// Sets up the documented configuration and plugin path, and returns a runner for one file.
function oxlintProject(t: { after: (fn: () => void) => void }, file: string, source: string) {
  const dir = mkdtempSync(join(tmpdir(), "nelcota-oxlint-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const config = codeBlocks("oxlint.md").find((block) => block.lang === "json");
  mkdirSync(join(dir, "lint"));
  copyFileSync(fileURLToPath(pluginUrl), join(dir, "lint", "oxlint-jsx-spacing.mjs"));
  writeFileSync(join(dir, ".oxlintrc.json"), config?.code ?? assert.fail("No Oxlint config."));
  writeFileSync(join(dir, file), source);

  const run = (...args: string[]) =>
    spawnSync(process.execPath, [oxlint ?? "", ...args, file], {
      cwd: dir,
      encoding: "utf8",
      timeout: 60_000,
    });

  return { run, read: () => readFileSync(join(dir, file), "utf8") };
}

test("fixes a fixture with the real Oxlint binary", { skip: skipOxlint }, (t) => {
  // Non-ASCII text before the boundaries checks that the plugin receives UTF-16 offsets.
  const lines = [
    "export const view = (",
    "  <AuthForm>",
    '    <form.Field name="café" />',
    "    {error != null && (",
    "      <AuthText>{error}</AuthText>",
    "    )}",
    "    {a ? (b ? <Notice /> : null) : null}",
    "    {notice && (<Notice /> as ReactNode)}",
    "    {hint ? (<Notice /> satisfies ReactNode) : null}",
    "    {extra && (<Notice />)!}",
    "    {(warning && <Notice />)}",
    "    <AuthButton />",
    "  </AuthForm>",
    ");",
    "",
  ];
  const boundaries = [3, 6, 7, 8, 9, 10, 11];
  const { run, read } = oxlintProject(t, "fixture.tsx", lines.join("\n"));

  const first = run();
  assert.equal(first.status, 1, first.stdout + first.stderr);
  assert.equal(first.stdout.match(/jsx-group-spacing/g)?.length, boundaries.length, first.stdout);

  run("--fix");
  const expected = lines.flatMap((line, index) => (boundaries.includes(index) ? ["", line] : line));
  assert.equal(read(), expected.join("\n"));

  const second = run();
  assert.equal(second.status, 0, second.stdout + second.stderr);
});

test("accepts and restores the documented auth form with Oxlint", { skip: skipOxlint }, (t) => {
  const example = codeBlocks("examples.md").find((block) =>
    block.heading.startsWith("Nested auth"),
  );
  const grouped = asModule(example?.code ?? assert.fail("No auth form example."));
  const ungrouped = grouped.replace(/\n\n(?= )/g, "\n");
  assert.notEqual(ungrouped, grouped);

  const clean = oxlintProject(t, "grouped.tsx", grouped).run();
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);

  const { run, read } = oxlintProject(t, "ungrouped.tsx", ungrouped);
  const first = run();
  assert.equal(first.status, 1, first.stdout + first.stderr);
  assert.equal(first.stdout.match(/jsx-group-spacing/g)?.length, 5, first.stdout);

  run("--fix");
  assert.equal(read(), grouped);
});

test("keeps every example After block in Oxfmt output", { skip: skipOxfmt }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), "nelcota-oxfmt-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const blocks = codeBlocks("examples.md").filter((block) => block.label !== "Before");
  assert.ok(blocks.length > 0);

  for (const block of blocks) {
    const source = asModule(block.code);
    const result = spawnSync(
      process.execPath,
      [oxfmt ?? "", `--stdin-filepath=example.${block.lang}`],
      { cwd: dir, input: source, encoding: "utf8", timeout: 60_000 },
    );

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, source, `${block.heading} (${block.label || "example"})`);
  }
});
