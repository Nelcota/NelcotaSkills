import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, realpathSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const root = realpathSync(join(import.meta.dirname, ".."));
const home = homedir();
const codex = join(process.env.CODEX_HOME || join(home, ".codex"), "skills");
const shared = join(home, ".agents", "skills");
const claude = join(process.env.CLAUDE_CONFIG_DIR || join(home, ".claude"), "skills");

function git(...args: string[]) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function linkedToClone(directory: string) {
  if (!existsSync(directory)) return false;
  return readdirSync(directory, { withFileTypes: true }).some((entry) => {
    if (!entry.name.startsWith("nelcota-") || !entry.isSymbolicLink()) return false;
    const link = join(directory, entry.name);
    return existsSync(link) && realpathSync(link) === join(root, entry.name);
  });
}

function update() {
  if (git("branch", "--show-current") !== "main") {
    throw new Error("Switch to main before updating Nelcota skills.");
  }

  // Codex also reads the shared directory. Keep a single link per skill.
  const groups = [[codex, shared], [claude]];
  const destinations = groups.map((paths) => ({ paths, target: paths.find(linkedToClone) }));
  execFileSync("git", ["pull", "--no-rebase", "--ff-only", "--no-autostash", "origin", "main"], {
    cwd: root, stdio: "inherit",
  });

  const names = git("ls-tree", "-r", "--name-only", "HEAD").split("\n")
    .filter((path) => /^nelcota-[a-z0-9-]+\/SKILL\.md$/.test(path))
    .map((path) => path.slice(0, -"/SKILL.md".length));
  let added = 0;
  for (const { paths, target } of destinations) {
    if (!target) continue;
    for (const name of names) {
      if (paths.some((path) => lstatSync(join(path, name), { throwIfNoEntry: false }))) continue;
      symlinkSync(join(root, name), join(target, name), process.platform === "win32" ? "junction" : "dir");
      added++;
    }
  }
  console.log(`Skills in the clone: ${names.length}. New links: ${added}.`);
  if (!destinations.some(({ target }) => target)) {
    console.log("No global links to this clone found. For Skills CLI installations, see the README.");
  }
}

try {
  update();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
