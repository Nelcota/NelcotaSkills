import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

type Convention = {
  roots: string[];
  page: RegExp;
  directoryPage?: boolean;
  groups?: boolean;
  skipDirectory?: RegExp;
  skipPage?: RegExp;
};

const conventions: Record<string, Convention[]> = {
  next: [
    {
      roots: ["app", "src/app"],
      page: /^page\.(?:[jt]sx?)$/,
      directoryPage: true,
      groups: true,
      skipDirectory: /^(?:_|@|\(\.{1,3}\))/,
    },
    {
      roots: ["pages", "src/pages"],
      page: /\.(?:[jt]sx?)$/,
      skipPage: /^(?:api\/|(?:_app|_document|_error|404|500)$)/,
    },
  ],
  "@sveltejs/kit": [
    { roots: ["src/routes"], page: /^\+page\.svelte$/, directoryPage: true, groups: true },
  ],
  nuxt: [{ roots: ["app/pages", "pages"], page: /\.vue$/, groups: true }],
  astro: [
    {
      roots: ["src/pages"],
      page: /\.(?:astro|html|md|mdx)$/,
      skipDirectory: /^_/,
      skipPage: /^(?:_|.*\/_|(?:404|500)$)/,
    },
  ],
};

function isDirectory(path: string) {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

function projectFrameworks(root: string) {
  const manifest = join(root, "package.json");
  if (!existsSync(manifest)) return [];

  const value: unknown = JSON.parse(readFileSync(manifest, "utf8"));
  if (!value || typeof value !== "object") return [];

  const fields = ["dependencies", "devDependencies", "peerDependencies"];
  const dependencies = Object.entries(value as Record<string, unknown>)
    .filter(([key]) => fields.includes(key))
    .flatMap(([, field]) => (field && typeof field === "object" ? Object.keys(field) : []));
  return Object.keys(conventions).filter((name) => dependencies.includes(name));
}

function* pageSegments(
  root: string,
  convention: Convention,
  parent: string[] = [],
): Generator<string[]> {
  for (const entry of readdirSync(join(root, ...parent), { withFileTypes: true })) {
    const { name } = entry;
    if (name.startsWith(".")) continue;

    if (entry.isDirectory() && !convention.skipDirectory?.test(name)) {
      yield* pageSegments(root, convention, [...parent, name]);
    }

    if (!entry.isFile() || !convention.page.test(name)) continue;
    if (convention.directoryPage) {
      yield parent;
      continue;
    }

    const stem = name.replace(convention.page, "");
    if (convention.skipPage?.test([...parent, stem].join("/"))) continue;
    if (stem.length) yield stem === "index" ? parent : [...parent, stem];
  }
}

export function sourceRoutes(root: string) {
  const frameworks = projectFrameworks(root);
  const paths = new Set<string>();
  const parameterized = new Set<string>();

  for (const framework of frameworks) {
    for (const convention of conventions[framework] ?? []) {
      const directory = convention.roots.map((path) => join(root, path)).find(isDirectory);
      if (!directory) continue;

      for (const segments of pageSegments(directory, convention)) {
        const parts = convention.groups
          ? segments.filter((part) => !/^\(.+\)$/.test(part))
          : segments;
        if (parts.some((part) => /\[.+?\]/.test(part))) {
          parameterized.add(`/${parts.join("/")}`);
          continue;
        }

        const urlParts = parts.map((part) =>
          encodeURIComponent(framework === "next" ? part.replace(/^%5f/i, "_") : part),
        );
        paths.add(`/${urlParts.join("/")}`);
      }
    }
  }

  return { frameworks, paths: [...paths].sort(), parameterized: [...parameterized].sort() };
}
