import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

// A standalone installation has no sibling skills or repository dependencies.
// A UTF-8 BOM from Windows PowerShell must still let the validator identify the bad key.
for (const name of ["color-audit", "cursor-audit", "form-audit", "gridlines", "keyboard-audit", "screen-sheet"]) {
  test(`${name} validates a BOM-prefixed plan before opening a browser when installed alone`, (t) => {
    const folder = mkdtempSync(join(tmpdir(), "nelcota-installed-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    const skill = join(folder, "skill");
    cpSync(new URL(`../nelcota-${name}/`, import.meta.url), skill, { recursive: true });
    const script = join(skill, "scripts", name === "screen-sheet" ? "sheet.mts" : "audit.mts");
    const plan = join(folder, "plan.json");
    const output = join(folder, "out");
    const args = name === "gridlines" ? [output, "--plan", plan] : name === "cursor-audit" ? [plan] : [plan, output];
    const settings = name === "gridlines" ? { viewports: { phone: { width: 390 } } } : {};
    writeFileSync(plan, "\uFEFF" + JSON.stringify({ ...settings, tiemout: 300 }));

    const result = spawnSync(process.execPath, [script, "http://127.0.0.1:9/", ...args], {
      cwd: folder, encoding: "utf8", timeout: 10_000, env: { ...process.env, PW_DIR: folder },
    });
    assert.ifError(result.error);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /Unknown key "tiemout"/);
    assert.equal(existsSync(output), false);
  });
}
