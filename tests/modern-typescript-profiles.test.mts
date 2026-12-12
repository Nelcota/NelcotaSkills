import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const tsc = join(root, "node_modules/typescript/bin/tsc");
const references = join(root, "nelcota-modern-typescript/references");
const guide = readFileSync(join(references, "tsconfig-and-tooling.md"), "utf8");

test("the documented configs run source, emit a consumable package and check browser code", t => {
  // Use the checkout's pinned @types/node without installing anything in the fixture.
  const dir = mkdtempSync(join(root, ".ts-profiles-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function write(path: string, contents: string) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, contents);
  }
  function run(folder: string, ...args: string[]) {
    return execFileSync(process.execPath, args, { cwd: join(dir, folder), encoding: "utf8" }).trim();
  }

  const configs = /^```json ((?:app|frontend|library)\/(?:tsconfig|package)\.json)\r?\n([\s\S]*?)^```/gm;
  for (const [, file, json] of guide.matchAll(configs)) {
    assert.ok(file && json);
    write(file, JSON.stringify(JSON.parse(json)));
  }
  const domain = 'export type Order = { id: string };\nexport const order: Order = { id: "123" };';
  write("app/src/domain/order.ts", domain);
  write("app/src/main.ts", 'import { order } from "#internal/domain/order.ts"; console.log(order.id);');
  run("app", tsc, "-p", ".");
  assert.equal(run("app", "src/main.ts"), "123");

  write("library/src/order.ts", domain);
  write("library/src/index.ts", 'export { order, type Order } from "./order.ts";');
  run("library", tsc, "-p", ".");
  const library = join(dir, "library");
  const installed = join(dir, "app/node_modules/@acme/orders");
  cpSync(join(library, "dist"), join(installed, "dist"), { recursive: true });
  cpSync(join(library, "package.json"), join(installed, "package.json"));
  write("app/src/consumer.ts", `
    import { order, type Order } from "@acme/orders";
    const id: Order["id"] = order.id;
    // @ts-expect-error The declaration must keep the id typed as a string.
    order.id satisfies number;
    console.log(id);
  `);
  run("app", tsc, "-p", ".");
  assert.equal(run("app", "src/consumer.ts"), "123");

  write("frontend/src/order.ts", domain);
  write("frontend/src/main.ts", 'import { order } from "./order"; document.title = order.id;');
  run("frontend", tsc, "-p", ".");
});

test("TypeScript snippets in the guides compile as standalone modules with the project settings", t => {
  const dir = mkdtempSync(join(root, ".ts-snippets-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({
    extends: "../tsconfig.json", include: ["*.mts"],
  }));
  for (const name of ["patterns", "type-system"]) {
    const text = readFileSync(join(references, `${name}.md`), "utf8");
    const blocks = [...text.matchAll(/^```ts\r?\n([\s\S]*?)^```/gm)];
    assert.ok(blocks.length > 0, name);
    blocks.forEach(([, source], index) => {
      assert.ok(source);
      writeFileSync(join(dir, `${name}-${index}.mts`), source);
    });
  }
  execFileSync(process.execPath, [tsc, "-p", dir], { encoding: "utf8" });
});
