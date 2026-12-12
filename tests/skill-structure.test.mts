import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// An installed skill is only its own folder, so these checks keep each SKILL.md usable from there.
const root = fileURLToPath(new URL("../", import.meta.url));
const skills = readdirSync(root).filter((name) => name.startsWith("nelcota-") && statSync(join(root, name)).isDirectory());

function markdownFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : markdownFiles(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

const withoutCode = (text: string) => text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");

// GitHub's heading anchors: lowercase, punctuation removed, spaces turned into hyphens.
function anchors(file: string): Set<string> {
  const headings = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "").matchAll(/^#{1,6}\s+(.+)$/gm);
  return new Set([...headings].map(([, heading]) => heading!.trim().toLowerCase()
    .replace(/[`*_~]/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-")));
}

test("every skill folder has frontmatter that names it and says when to use it", () => {
  assert.ok(skills.length > 0);
  for (const skill of skills) {
    const text = readFileSync(join(root, skill, "SKILL.md"), "utf8");
    const [, frontmatter = ""] = /^---\n([\s\S]*?)\n---\n/.exec(text.replace(/\r\n/g, "\n")) ?? [];
    const fields = Object.fromEntries(frontmatter.split("\n").map((line) => {
      const separator = line.indexOf(":");
      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
    }));
    assert.deepEqual(Object.keys(fields).sort(), ["description", "name"], `${skill}: frontmatter keys`);
    assert.equal(fields.name, skill, `${skill}: name must match its folder`);
    assert.ok(fields.description && fields.description.length <= 1024, `${skill}: description of 1 to 1024 characters`);
  }
});

test("relative links and anchors in the documentation resolve", () => {
  const broken: string[] = [];
  for (const file of markdownFiles(root)) {
    const [folder] = relative(root, file).split(sep);
    for (const [, href] of withoutCode(readFileSync(file, "utf8")).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (!href || /^[a-z]+:/i.test(href)) continue;
      const [path = "", anchor] = href.split("#");
      const target = path ? resolve(dirname(file), decodeURIComponent(path)) : file;
      const where = `${relative(root, file)} -> ${href}`;
      if (folder && skills.includes(folder) && relative(root, target).split(sep)[0] !== folder) {
        broken.push(`outside installed skill: ${where}`);
      } else if (!existsSync(target)) broken.push(`missing ${where}`);
      else if (anchor && target.endsWith(".md") && !anchors(target).has(decodeURIComponent(anchor))) {
        broken.push(`anchor ${where}`);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test("documented script and example commands resolve inside each installed skill", () => {
  for (const skill of skills) {
    for (const file of markdownFiles(join(root, skill))) {
      const text = readFileSync(file, "utf8");
      for (const [, path] of text.matchAll(/\bnode\s+["']?([\w.-][\w./-]*\.mts)\b/g)) {
        const target = resolve(root, skill, path!);
        assert.equal(relative(root, target).split(sep)[0], skill, `${file}: node ${path}`);
        assert.ok(existsSync(target), `${file}: node ${path} must exist in the skill folder`);
      }
    }
    const text = readFileSync(join(root, skill, "SKILL.md"), "utf8");
    // A path from the repository root, unlike an absolute placeholder such as /path/to/nelcota-x/scripts.
    for (const pattern of [/(?<![\w/])tests\//, /node --test/, /npm run check/, /(?<![\w/])nelcota-[\w-]+\/(?:scripts|examples)\//]) {
      assert.doesNotMatch(text, pattern, `${skill}: SKILL.md refers to the repository checkout`);
    }
  }
});
