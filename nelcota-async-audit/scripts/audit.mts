import { realpathSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { inspect } from "./inspect.mts";

const usage = "node audit.mts [--json] [--strict] <file.ts|file.js> [...]";

function loadCompiler() {
  const require = createRequire(
    process.env.TS_DIR ? resolve(process.env.TS_DIR, "package.json") : import.meta.url,
  );
  try {
    const ast: typeof import("typescript/unstable/ast") = require("typescript/unstable/ast");
    const sync: typeof import("typescript/unstable/sync") = require("typescript/unstable/sync");
    return { ast, API: sync.API, SignatureKind: sync.SignatureKind, TypeFlags: sync.TypeFlags };
  } catch (error) {
    throw new Error(
      `Set TS_DIR to a tool directory containing node_modules/typescript 7.0.2. ${String(error)}`,
    );
  }
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { json: { type: "boolean" }, strict: { type: "boolean" }, help: { type: "boolean" } },
  });

  if (values.help) return console.log(usage);
  if (!positionals.length) throw new Error(usage);

  // Resolve linked installations before TypeScript searches ancestors for the project's tsconfig.
  const paths = new Map<string, string>();
  for (const path of positionals) {
    const file = realpathSync.native(resolve(path));
    if (
      !/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(file) ||
      /\.d\.[cm]?ts$/i.test(file) ||
      !statSync(file).isFile()
    ) {
      throw new Error(`Expected a JavaScript or TypeScript source file. Received ${file}`);
    }
    if (!paths.has(file)) paths.set(file, relative(process.cwd(), path));
  }

  const compiler = loadCompiler();
  const api = new compiler.API();
  try {
    const snapshot = api.updateSnapshot({ openFiles: [...paths.keys()] });
    const reports = Array.from(paths, ([file, displayPath]) => {
      const project = snapshot.getDefaultProjectForFile(file);
      const source = project?.program.getSourceFile(file);
      if (!project || !source) throw new Error(`Could not load ${file}`);

      const [configError] = project.program.getConfigFileParsingDiagnostics();
      if (configError)
        throw new Error(`${project.configFileName} TS${configError.code} ${configError.text}`);
      const [error] = project.program.getSyntacticDiagnostics(file);
      if (error) {
        const { line, character } = source.getLineAndCharacterOfPosition(error.pos);
        throw new Error(`${file}:${line + 1}:${character + 1} TS${error.code} ${error.text}`);
      }

      return { file: displayPath, ...inspect(source, project, compiler) };
    });

    if (values.json) {
      console.log(JSON.stringify({ files: reports }, null, 2));
    } else {
      for (const { file, findings, unknownTypes } of reports) {
        console.log(
          `${file} — ${findings.length} candidates, ${unknownTypes.length} unresolved types`,
        );

        for (const { line, column, rule, message } of findings) {
          console.log(`${file}:${line}:${column} [${rule}] ${message}`);
        }

        for (const { line, column } of unknownTypes) {
          console.log(`${file}:${line}:${column} [unknown-type] Check this expression manually.`);
        }
      }
    }

    if (values.strict && reports.some(({ findings }) => findings.length)) process.exitCode = 1;
  } finally {
    api.close();
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
}
