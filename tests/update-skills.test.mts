import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("updates linked agents from main without replacing copies or publishing drafts", (t) => {
  const home = mkdtempSync(join(tmpdir(), "nelcota-update-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const origin = join(home, "origin");
  const clone = join(home, "clone");
  const shared = join(home, ".agents", "skills");
  const codex = join(home, ".codex", "skills");
  const claude = join(home, ".claude", "skills");
  const env = { ...process.env, HOME: home, USERPROFILE: home, CODEX_HOME: "", CLAUDE_CONFIG_DIR: "" };
  const git = (...args: string[]) => execFileSync("git", args, { env, cwd: home, stdio: "pipe" });
  const commit = () => {
    git("-C", origin, "add", ".");
    git("-C", origin, "-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "-m", "Update skills");
  };
  const update = () => execFileSync(process.execPath, ["scripts/update-skills.mts"], {
    cwd: clone, env, encoding: "utf8", stdio: "pipe",
  });
  function skill(base: string, name: string, content: string) {
    mkdirSync(join(base, name), { recursive: true });
    writeFileSync(join(base, name, "SKILL.md"), content);
  }

  git("init", "-b", "main", origin);
  writeFileSync(join(origin, "README.md"), "original");
  skill(origin, "nelcota-first", "old");
  commit();
  git("clone", origin, clone);
  git("-C", clone, "config", "pull.rebase", "true");
  writeFileSync(join(clone, "README.md"), "work in progress");
  mkdirSync(join(clone, "scripts"));
  copyFileSync(new URL("../scripts/update-skills.mts", import.meta.url), join(clone, "scripts/update-skills.mts"));
  for (const dir of [shared, claude]) {
    mkdirSync(dir, { recursive: true });
    symlinkSync(join(clone, "nelcota-first"), join(dir, "nelcota-first"), process.platform === "win32" ? "junction" : "dir");
  }
  skill(codex, "nelcota-second", "custom");
  skill(clone, "nelcota-draft", "untracked");
  skill(origin, "nelcota-first", "new");
  skill(origin, "nelcota-second", "published");
  commit();

  git("-C", clone, "switch", "-c", "feature");
  assert.throws(update, /Switch to main/);
  git("-C", clone, "switch", "main");
  assert.match(update(), /New links: 1/);
  assert.equal(readFileSync(join(clone, "README.md"), "utf8"), "work in progress");
  assert.equal(readFileSync(join(shared, "nelcota-first", "SKILL.md"), "utf8"), "new");
  assert.equal(realpathSync(join(claude, "nelcota-second")), realpathSync(join(clone, "nelcota-second")));
  assert.equal(readFileSync(join(codex, "nelcota-second", "SKILL.md"), "utf8"), "custom");
  assert.equal(existsSync(join(shared, "nelcota-second")), false);
  assert.equal(existsSync(join(claude, "nelcota-draft")), false);
  assert.match(update(), /New links: 0/);
});
