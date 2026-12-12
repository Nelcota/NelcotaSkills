import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

function installScanner(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), "nelcota-async-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  cpSync(join(root, "nelcota-async-audit"), join(folder, "skill"), { recursive: true });
  const scan = (...args: string[]) => {
    const result = spawnSync(process.execPath, ["skill/scripts/audit.mts", ...args], {
      cwd: folder, encoding: "utf8", timeout: 30_000, env: { ...process.env, TS_DIR: root },
    });
    assert.ifError(result.error);
    return result;
  };

  writeFileSync(join(folder, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, allowJs: true, jsx: "preserve" },
  }));
  return { folder, scan };
}

test("the installed async scanner distinguishes typed candidates from handled calls", (t) => {
  const { folder, scan } = installScanner(t);
  writeFileSync(join(folder, "work.ts"), "export async function save(n: number) { return n > 0; }");
  writeFileSync(join(folder, "risk.ts"), [
    '\uFEFFimport { save } from "./work.js";',
    'const rows = [1, 2];',
    'async function submit() {',
    '  save(1);',
    '  void save(2);',
    '  rows.forEach(save);',
    '  const valid = rows.filter(async (n) => n > 0);',
    '  const done = await rows.map(save);',
    '  rows.map(save);',
    '  save(3).finally(() => {});',
    '  if (save(5)) return;',
    '  await Promise.all([await save(6), save(7)]);',
    '  return new Promise<void>(async (resolve) => { await save(4); resolve(); });',
    '}',
  ].join("\r\n"));
  writeFileSync(join(folder, "safe.tsx"), `
    import { save } from "./work.js";
    // rows.forEach(async () => {});
    const text = <span>new Promise(async () =&gt; ...)</span>;
    const custom = { async forEach(fn: () => Promise<boolean>) { await fn(); } };
    async function submit() {
      await custom.forEach(() => save(1));
      const values = await Promise.all([1, 2].map(save));
      values.filter(ok => ok);
      [1, 2].forEach(n => { void save(n).catch(() => {}); });
      save(1).then(() => {}, () => {});
      await new Promise<void>((resolve) => resolve());
      return save(2);
    }
    throw new Error("Analyzed code must never run");
  `);
  writeFileSync(join(folder, "sample.js"), `
    async function load() { return 1; }
    load();
    unknownApi();
  `);
  const result = scan("--strict", "--json", "risk.ts", "safe.tsx", "sample.js", "risk.ts");
  assert.equal(result.status, 1, result.stderr + result.stdout);
  const { files } = JSON.parse(result.stdout);
  assert.equal(files.length, 3);
  assert.deepEqual(files[0].findings.map(({ rule, line }: { rule: string; line: number }) => [rule, line]), [
    ["floating-promise", 4], ["void-promise", 5], ["async-for-each", 6], ["async-predicate", 7],
    ["await-array", 8], ["discarded-array", 9], ["floating-promise", 10], ["promise-condition", 11],
    ["await-in-join", 12], ["async-executor", 13],
  ]);
  assert.equal(files[0].findings[0].column, 3);
  assert.deepEqual(files[0].unknownTypes, []);
  assert.deepEqual(files[1], { file: "safe.tsx", findings: [], unknownTypes: [] });
  assert.equal(files[2].findings.length, 1);
  assert.equal(files[2].findings[0].rule, "floating-promise");
  assert.deepEqual(files[2].unknownTypes, [{ line: 4, column: 5 }]);
  const advisory = scan("risk.ts");
  assert.equal(advisory.status, 0, advisory.stderr);
  assert.match(advisory.stdout, /risk\.ts:4:3/);
  assert.equal(scan("--strict", "safe.tsx").status, 0);
  assert.equal(existsSync(join(folder, "work.js")), false);
});

test("unions, optional chains and nested handlers keep their own type information", (t) => {
  const { folder, scan } = installScanner(t);
  writeFileSync(join(folder, "branches.ts"), `
    export {};
    declare const items: number[] | string[];
    declare const optional: number[] | undefined;
    declare function task(): Promise<number> | Promise<string>;
    declare function maybeTask(): Promise<boolean> | undefined;
    async function review() {
      task().then(() => task(), () => {});
      task().catch(() => { throw new Error(); });
      optional?.forEach(async n => n);
      items.filter(async n => Boolean(n));
      if (!(task())) return;
      if (maybeTask()) return;
      await Promise.all([(await task()), task()]);
    }
    interface PromiseConstructor { new (callback: () => Promise<void>): object }
    declare const Local: PromiseConstructor;
    const other = new Local(async () => {});
    async function test() {}
    test();
  `);
  const branches = scan("--json", "branches.ts");
  assert.equal(branches.status, 0, branches.stderr);
  assert.deepEqual(JSON.parse(branches.stdout).files[0].findings.map((f: { rule: string }) => f.rule), [
    "floating-promise", "floating-promise", "async-for-each", "async-predicate",
    "promise-condition", "await-in-join", "floating-promise",
  ]);
});

test("logical and conditional expressions preserve awaited, returned and discarded results", (t) => {
  const { folder, scan } = installScanner(t);
  const checks = [
    ["flag && load();", "floating-promise"],
    ["flag || load();", "floating-promise"],
    ["flag ? load() : load();", "floating-promise", "floating-promise"],
    ["void (flag ? load() : null);", "void-promise"],
    ["load(), await load();", "floating-promise"],
    ["if (load() && flag) return;", "promise-condition"],
    ["if (flag && load()) return;", "promise-condition"],
    ["if (pending) { await pending; }", "promise-condition"],
    ["if (!pending) return;", "promise-condition"],
    ["if (maybe) await maybe;"],
    ["await (flag && load());"],
    ["await (flag ? load() : load());"],
    ["if (await load() && flag) return;"],
    ["const value = flag && load();"],
    ["return flag ? load() : load();"],
  ] as const;
  const prefix = [
    "export {}; declare const flag: boolean; declare function load(): Promise<boolean>;",
    "async function run(pending: Promise<boolean>, maybe?: Promise<boolean>) {",
  ];
  writeFileSync(join(folder, "usage.ts"), [...prefix, ...checks.map(([code]) => code), "}"].join("\n"));
  const result = scan("--json", "usage.ts");
  assert.equal(result.status, 0, result.stderr);
  const { findings } = JSON.parse(result.stdout).files[0];
  assert.deepEqual(findings.map((f: { line: number; rule: string }) => [f.line, f.rule]),
    checks.flatMap(([, ...rules], i) => rules.map(rule => [prefix.length + i + 1, rule])));
});

test("distinguishes recovery from rethrow and follows built-in callback contracts", (t) => {
  const { folder, scan } = installScanner(t);
  writeFileSync(join(folder, "callbacks.ts"), `
    export {};
    declare function load(): Promise<number>;
    declare function log(e: unknown): void;
    load().then(undefined, log);
    load().then(null, log);
    load()["catch"](log);
    load().catch(error => { try { throw error; } catch { log(error); } });
    load().catch(error => { const later = () => { throw error; }; log(later); });
    load().catch(error => { if (error) throw error; });
    load().catch(error => { try { log(error); } catch { throw error; } });
    load().then(async () => load(), log);
    new Map([[1, 2]]).forEach(async () => load());
    new Set([1]).forEach(async () => load());
    [1]["forEach"](async () => load());
    const custom = { forEach(fn: () => Promise<number>) { return fn(); } };
    await custom.forEach(async () => load());
    await Promise.all(([await load(), load()]));
    const save: () => void = async () => { await load(); };
    const safe: () => void = () => {};
    [1].forEach(save);
    [1].forEach(safe);
    load().catch(save);
    load().catch(safe);
    let mutable: () => void = async () => { await load(); };
    mutable = safe;
    [1].forEach(mutable);
  `);
  const result = scan("--json", "callbacks.ts");
  assert.equal(result.status, 0, result.stderr);
  const { findings } = JSON.parse(result.stdout).files[0];
  assert.deepEqual(findings.map((f: { line: number; rule: string }) => [f.line, f.rule]), [
    [10, "floating-promise"], [11, "floating-promise"], [12, "floating-promise"],
    [13, "async-for-each"], [14, "async-for-each"], [15, "async-for-each"], [18, "await-in-join"],
    [21, "async-for-each"], [23, "floating-promise"],
  ]);
});

test("invalid files and configuration produce an input error instead of a clean report", (t) => {
  const { folder, scan } = installScanner(t);
  writeFileSync(join(folder, "broken.ts"), "async function broken( {");
  assert.equal(scan("broken.ts").status, 2);
  assert.equal(scan("missing.ts").status, 2);
  assert.equal(scan().status, 2);
  writeFileSync(join(folder, "valid.ts"), "export const value = 1;");
  writeFileSync(join(folder, "tsconfig.json"), '{"compilerOptions":{"strcit":true}}');
  const invalid = scan("--json", "--strict", "valid.ts");
  assert.equal(invalid.status, 2, invalid.stdout);
  assert.match(invalid.stderr, /strcit/);
  assert.equal(invalid.stdout, "");
});

test("only top-level test registrations from node:test are exempt", () => {
  const result = spawnSync(process.execPath, [
    "nelcota-async-audit/scripts/audit.mts", "--strict", "--json", "tests/async-audit.test.mts",
  ], { cwd: root, encoding: "utf8", timeout: 30_000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.deepEqual(JSON.parse(result.stdout).files[0].unknownTypes, []);
});

test("a linked skill uses the target project's types and reports the first path once", (t) => {
  const { folder, scan } = installScanner(t);
  const target = join(root, "nelcota-async-audit");
  symlinkSync(target, join(folder, "linked"), process.platform === "win32" ? "junction" : "dir");
  const example = join("examples", "order-summary.mts");
  const linked = join("linked", example);
  const result = scan("--json", "--strict", linked, join(target, example));
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.deepEqual(JSON.parse(result.stdout).files, [{ file: linked, findings: [], unknownTypes: [] }]);
});
