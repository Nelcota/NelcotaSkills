import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

function installed(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "null audit "));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(join(root, "nelcota-null-checks"), join(cwd, "skill"), { recursive: true });
  function run(...args: string[]) {
    const result = spawnSync(process.execPath, args, {
      cwd, encoding: "utf8", timeout: 30_000, env: { ...process.env, TS_DIR: root },
    });
    assert.ifError(result.error);
    return result;
  }
  return {
    run, cwd,
    write: (name: string, text: string) => writeFileSync(join(cwd, name), text),
    audit: (...args: string[]) => run("skill/scripts/audit.mts", ...args),
  };
}

type Hit = { line: number; column: number; rule: string };
const hits = (file: { findings: Hit[] }) => file.findings.map(hit => [hit.line, hit.rule]);

test("installed scanner uses project settings, imported types, narrowing and actual JSX children", t => {
  const { write, cwd, audit, run } = installed(t);
  write("base.json", JSON.stringify({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true } }));
  write("tsconfig.json", JSON.stringify({ extends: "./base.json", compilerOptions: { jsx: "preserve", noUncheckedIndexedAccess: true } }));
  write("model.ts", "export type Row = { name: string }; export type Count = number | null;");
  const input = [
    'import type { Row, Count } from "./model";',
    'declare const count: Count, rows: Row[], user: { profile: Row | null } | undefined;',
    'const fallback = count || 10;',
    'const cleared = count ?? 10;',
    'const label = user?.profile.name;',
    'const first = rows[0].name;',
    'const found = rows.find(r => r.name).name;',
    'const last = rows.at(-1).name;',
    'const asserted = count!;',
    'const cast = count as number;',
    'const view = <div>{rows.length && <b/>}</div>;',
    'if (!count) throw new Error("must never execute");',
    'if (count === null) console.log("unreachable");',
    'const redundant = count ?? 0;',
    'const sure = count!;',
    'const optional = count?.toFixed();',
    'function parse(raw: unknown) { return raw as Row; }',
  ].join("\r\n");
  write("case.tsx", "\uFEFF" + input);
  write("safe.tsx", `
    import type { Row } from "./model";
    declare const user: { profile?: Row } | undefined, rows: Row[], limit: number | undefined;
    const view = <div title={rows.length && "title"}>{rows.length > 0 && <b/>}</div>;
    const label = user?.profile?.name;
    const limitValue = limit ?? 5;
    const first = rows[0]?.name, last = rows.at(-1)?.name;
    const found = rows.find(r => r.name);
    if (found) console.log(found.name);
    const present = (n: 1 | 2 | null) => n || 3;
    const narrow = (s: string | null) => s as string | null;
    const test = (s: string | undefined) => s == null;
    const safe = (v: number | null) => v === null ? 0 : v.toFixed();
    const text = "count! || Number(null)";
    // user!.profile.name
    throw new Error("Do not execute inspected code");
  `);
  const result = audit("--json", "--strict", "case.tsx", "safe.tsx", "./case.tsx");
  assert.equal(result.status, 1, result.stderr + result.stdout);
  const { files } = JSON.parse(result.stdout);
  assert.equal(files.length, 2);
  assert.deepEqual(files[0].options, {
    config: "tsconfig.json", strictNullChecks: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
  });
  assert.deepEqual(hits(files[0]), [
    [3, "falsy-fallback"], [4, "null-fallback"], [5, "unsafe-access"], [6, "unsafe-access"],
    [7, "unsafe-access"], [8, "unsafe-access"], [9, "non-null-assertion"], [10, "nullable-cast"],
    [11, "jsx-number"], [12, "falsy-guard"], [13, "redundant-guard"], [14, "redundant-fallback"],
    [15, "redundant-assertion"], [16, "redundant-optional"], [17, "unknown-cast"],
  ]);
  assert.equal(files[0].findings[0].column, 18);
  assert.deepEqual(files[1].findings, []);
  assert.equal(readFileSync(join(cwd, "case.tsx"), "utf8"), "\uFEFF" + input);
  assert.equal(existsSync(join(cwd, "model.js")), false);
  assert.equal(audit("--strict", "safe.tsx").status, 0);
  assert.equal(run("skill/examples/behavior-matrix.mts").status, 0);
});

test("handles JavaScript, built-in coercion, unchecked indexing and gaps in type information", t => {
  const { audit, write } = installed(t);
  write("case.js", [
    'const rows = [{ id: 1 }];',
    'const a = rows[0].id;',
    'const b = rows.at(0).id;',
    'const c = Number(null), d = Number("  "), e = Number("2");',
    'const f = Boolean("false"), g = Boolean(false);',
    'const h = isNaN(""), i = isFinite(null), j = Number.isFinite(null);',
    'function local(Number, Boolean) { return [Number(null), Boolean("false")]; }',
    'const missing = unknownInput || 5;',
    'const first = rows[1]?.id;',
  ].join("\n"));
  const result = audit("--json", "case.js");
  assert.equal(result.status, 0, result.stderr);
  const { files: [file] } = JSON.parse(result.stdout);
  assert.equal(file.options.config, null);
  assert.deepEqual(hits(file), [
    [2, "unchecked-index"], [3, "unsafe-access"], [4, "number-coercion"], [4, "number-coercion"],
    [5, "boolean-coercion"], [6, "global-coercion"], [6, "global-coercion"],
  ]);
  assert.ok(file.unknownTypes.some(({ line }: Hit) => line === 8));
  assert.match(audit("case.js").stdout, /case\.js:2:11 \[unchecked-index\]/);
});

test("guards on unchecked lookup results survive simplification and declared keys stay precise", t => {
  const { audit, write } = installed(t);
  write("lookups.ts", [
    "declare const rows: { name: string }[], key: string, enabled: boolean;",
    "declare const dict: Record<string, { name: string }>;",
    "declare const fixed: { required: string; [k: string]: string };",
    "const first = rows[0], entry = dict[key];",
    "const safe = first?.name, alt = entry ?? { name: 'none' };",
    "const known = fixed.required.length, tuple = ([1] as const)[0].toFixed();",
    "const dynamic = dict[key].name;",
    "const arbitrary = dict.anyKey.name;",
    "const forced = rows[1]!.name;",
    "const selected = [0, 1, null].filter(Boolean);",
    "const objects = rows.filter(Boolean);",
    "const kept = rows[1]?.name, preserved = dict[key]?.name;",
    "const forcedOn = enabled || true;",
    "const logical = enabled || rows.length > 0;",
    "const preservedFalse = enabled || false;",
    "declare const amount: number | null, title: string | undefined;",
    "if (!amount || !title) console.log('missing');",
    "const absent = !amount;",
    "if (rows.length || enabled) console.log('visible');",
    "const defaultTitle = title || '';",
  ].join("\n"));
  const result = audit("--json", "lookups.ts");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(hits(JSON.parse(result.stdout).files[0]), [
    [7, "unchecked-index"], [8, "unchecked-index"], [9, "unchecked-index"],
    [10, "falsy-filter"], [13, "falsy-fallback"],
    [17, "falsy-guard"], [17, "falsy-guard"], [18, "falsy-guard"],
  ]);
});

test("loose null checking prevents unsafe simplification advice and bad inputs fail explicitly", t => {
  const { audit, write } = installed(t);
  write("tsconfig.json", '{"compilerOptions":{"strict":true,"strictNullChecks":false}}');
  write("loose.ts", "export function read(s: string | null) { if (s === null) return; return s ?? 'none'; }");
  const result = audit("--json", "--strict", "loose.ts");
  assert.equal(result.status, 0, result.stderr);
  const { files: [file] } = JSON.parse(result.stdout);
  assert.equal(file.options.strictNullChecks, false);
  assert.deepEqual(file.findings, []);
  write("bad.ts", "const broken = {");
  write("ambient.d.ts", "declare const n: number;");
  for (const args of [[], ["--unknown"], ["bad.ts"], ["ambient.d.ts"], ["absent.ts"], ["."]]) {
    assert.equal(audit(...args).status, 2, String(args));
  }
});
