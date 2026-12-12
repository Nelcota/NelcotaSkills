import { statSync } from "node:fs";
import { createRequire } from "node:module";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Project } from "typescript/unstable/sync";
import { inspectFile } from "./inspect.mts";

const usage = "node audit.mts [--json] [--strict] <file.ts|file.js> [...]";

function loadCompiler() {
  const require = createRequire(
    process.env.TS_DIR ? resolve(process.env.TS_DIR, "package.json") : import.meta.url,
  );
  try {
    const { version } = require("typescript");
    if (version !== "7.0.2") throw new Error(`Found TypeScript ${version}.`);
    const ast: typeof import("typescript/unstable/ast") = require("typescript/unstable/ast");
    const sync: typeof import("typescript/unstable/sync") = require("typescript/unstable/sync");
    return { ast, API: sync.API, TypeFlags: sync.TypeFlags };
  } catch (error) {
    throw new Error(
      `Set TS_DIR to a trusted directory containing node_modules/typescript 7.0.2. ${String(error)}`,
    );
  }
}

function settings(project: Project) {
  const options = project.compilerOptions;
  // Strict defaults to true in the pinned compiler. A specific override wins.
  return {
    config:
      project.configFileName === "/dev/null/inferred"
        ? null
        : relative(process.cwd(), project.configFileName),
    strictNullChecks: options.strictNullChecks ?? options.strict ?? true,
    noUncheckedIndexedAccess: options.noUncheckedIndexedAccess ?? false,
    exactOptionalPropertyTypes: options.exactOptionalPropertyTypes ?? false,
  };
}

function scan(paths: string[]) {
  const files = [...new Set(paths.map((path) => resolve(path)))];
  for (const file of files) {
    if (
      !/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(file) ||
      /\.d\.[cm]?ts$/i.test(file) ||
      !statSync(file).isFile()
    ) {
      throw new Error(`Expected a JavaScript or TypeScript source file. Received ${file}`);
    }
  }

  const compiler = loadCompiler();
  const api = new compiler.API();
  try {
    const snapshot = api.updateSnapshot({ openFiles: files });
    return files.map((file) => {
      const project = snapshot.getDefaultProjectForFile(file);
      const source = project?.program.getSourceFile(file);
      if (!project || !source) throw new Error(`Could not load ${file}`);

      const error =
        project.program.getConfigFileParsingDiagnostics()[0] ??
        project.program.getSyntacticDiagnostics(file)[0];
      if (error) throw new Error(`${file} TS${error.code} ${error.text}`);

      const options = settings(project);
      return {
        file: relative(process.cwd(), file),
        options,
        ...inspectFile(source, project, compiler, options),
      };
    });
  } finally {
    api.close();
  }
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { json: { type: "boolean" }, strict: { type: "boolean" }, help: { type: "boolean" } },
  });

  if (values.help) return console.log(usage);
  if (!positionals.length) throw new Error(usage);

  const files = scan(positionals);

  if (values.json) {
    console.log(JSON.stringify({ files }, null, 2));
  } else {
    for (const { file, options, findings, unknownTypes } of files) {
      const { config, ...flags } = options;
      const summary = Object.entries(flags)
        .map(([name, enabled]) => `${name}=${enabled}`)
        .join(" ");
      console.log(`${file} (${config ?? "inferred"}) ${summary}`);
      console.log(`${findings.length} candidates, ${unknownTypes.length} unresolved types`);

      for (const { line, column, rule, message, evidence } of findings) {
        console.log(`${file}:${line}:${column} [${rule}] ${message} (${evidence})`);
      }
    }
  }

  if (values.strict && files.some((file) => file.findings.length)) process.exitCode = 1;
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
