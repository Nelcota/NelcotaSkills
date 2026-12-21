// TypeScript 7: the checker runs in the native tsgo process and answers through `typescript/unstable/sync`.
// That API is marked unstable, so only the few calls below are used, and the module is checked before the audit runs.

import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { fail, isRecord, ok, type Result } from '../kit/result.ts'
import { describeType, type TypeAccess } from './describe.ts'
import type { AstNode, Diagnostic, Engine, Kinds, SourceUnit } from './engine.types.ts'
import type { TypeScriptPackage } from './load.ts'
import { fieldOf, isSourcePath, itemsOf, kindsOf, toPosix } from './shared.ts'

type NativeType = {
  flags: number
  value?: unknown
  intrinsicName?: string
  isUnionType: () => boolean
  getTypes: () => readonly NativeType[] | undefined
  isTypeReference: () => boolean
}

type NativeSymbol = { id: number; flags: number }

type NativeChecker = {
  getTypeAtLocation: (node: AstNode) => NativeType | undefined
  getContextualType: (node: AstNode) => NativeType | undefined
  isTypeAssignableTo: (source: NativeType, target: NativeType) => boolean
  typeToString: (type: NativeType) => string
  getSymbolAtLocation: (node: AstNode) => NativeSymbol | undefined
  getAliasedSymbol: (symbol: NativeSymbol) => NativeSymbol
  getTypeArguments: (type: NativeType) => readonly NativeType[]
}

type NativeNode = AstNode & {
  forEachChild: (visit: (node: NativeNode) => undefined) => undefined
  getStart: () => number
  getEnd: () => number
  getSourceFile: () => { fileName: string }
}

type NativeFile = NativeNode & { text: string }

type NativeDiagnostic = { fileName?: string | undefined; code: number; category: number }

type NativeProgram = {
  getSourceFileNames: () => readonly string[]
  getSourceFile: (file: string) => NativeFile | undefined
  getSyntacticDiagnostics: () => readonly NativeDiagnostic[]
  getSemanticDiagnostics: () => readonly NativeDiagnostic[]
  getProgramDiagnostics: () => readonly NativeDiagnostic[]
}

// 7.0 has compilerOptions on the project; 7.1 moved them to parsedCommandLine.options.
type NativeProject = {
  compilerOptions?: Record<string, unknown>
  parsedCommandLine?: { options: Record<string, unknown> }
  program: NativeProgram
  checker: NativeChecker
}

type NativeSnapshot = { getProjects: () => readonly NativeProject[] }

// 7.0 opens projects with updateSnapshot; 7.1 made that private and added createSnapshot.
type NativeClient = {
  createSnapshot?: (params: { openProjects: string[] }) => NativeSnapshot
  updateSnapshot?: (params: { openProjects: string[] }) => NativeSnapshot
  close: () => void
}

type NativeApi = {
  API: new (options: { cwd: string }) => NativeClient
  TypeFlags: Record<string, unknown>
  SymbolFlags: Record<string, unknown>
  DiagnosticCategory: Record<string, unknown>
}

// The module behind typescript/unstable/sync of a 7.x package: the version gate chose it, its constructor and enums confirm it.
const isNativeApi = (value: unknown): value is NativeApi =>
  isRecord(value) && typeof value['API'] === 'function' && isRecord(value['TypeFlags']) && isRecord(value['SymbolFlags']) && isRecord(value['DiagnosticCategory'])

const hasSyntaxKind = (value: unknown): value is { SyntaxKind: Record<string, unknown> } => isRecord(value) && isRecord(value['SyntaxKind'])

// A node of this API: a numeric kind and the methods every node has.
const isNativeNode = (value: unknown): value is NativeNode =>
  typeof value === 'object' && value !== null && typeof Reflect.get(value, 'kind') === 'number' && typeof Reflect.get(value, 'forEachChild') === 'function'

// 7.0 exports the API under unstable/; 7.1 moved it to the package root (typescript/sync, typescript/ast).
const importFrom = async (typescript: TypeScriptPackage, subpaths: string[]): Promise<unknown> => {
  const require = createRequire(join(typescript.dir, 'package.json'))

  for (const subpath of subpaths) {
    const resolved = resolveExport(require, `typescript/${subpath}`)

    if (resolved !== null) return import(pathToFileURL(resolved).href)
  }

  return null
}

const resolveExport = (require: NodeJS.Require, specifier: string) => {
  try {
    return require.resolve(specifier)
  } catch {
    return null
  }
}

const openProjects = (client: NativeClient, configs: string[]) => {
  const open = client.createSnapshot ?? client.updateSnapshot

  return open === undefined ? null : open.call(client, { openProjects: configs }).getProjects()
}

const typeAccess = (api: NativeApi, checker: NativeChecker): TypeAccess<NativeType> => ({
  flags: api.TypeFlags,
  flagsOf: (type) => type.flags,
  valueOf: (type) => type.value,
  intrinsicNameOf: (type) => type.intrinsicName ?? null,
  members: (type) => (type.isUnionType() ? (type.getTypes() ?? []) : null),
  typeArguments: (type) => (type.isTypeReference() ? checker.getTypeArguments(type) : []),
  text: (type) => checker.typeToString(type),
})

type Loaded = { api: NativeApi; kinds: Kinds; projects: readonly NativeProject[]; client: NativeClient }

const collectSources = (projects: readonly NativeProject[]) => {
  const owner = new Map<string, NativeProject>()
  const sources: SourceUnit<NativeNode>[] = []

  for (const project of projects) {
    const paths = project.program.getSourceFileNames().map(toPosix).filter((path) => isSourcePath(path) && !owner.has(path))

    for (const path of paths) {
      const file = project.program.getSourceFile(path)

      if (file === undefined) continue

      owner.set(path, project)
      sources.push({ path, root: file, text: file.text })
    }
  }

  return { owner, sources }
}

const errorsOf = (loaded: Loaded): Diagnostic[] => {
  const error = loaded.api.DiagnosticCategory['Error']
  const all = loaded.projects.flatMap((project) => [
    ...project.program.getProgramDiagnostics(),
    ...project.program.getSyntacticDiagnostics(),
    ...project.program.getSemanticDiagnostics(),
  ])

  return all.filter((diagnostic) => diagnostic.category === error).map((diagnostic) => ({ file: diagnostic.fileName === undefined ? null : toPosix(diagnostic.fileName), code: diagnostic.code }))
}

const childrenOf = (node: NativeNode) => {
  const found: NativeNode[] = []

  node.forEachChild((child) => {
    found.push(child)
  })

  return found
}

const numberFlag = (flags: Record<string, unknown>, name: string) => {
  const value = flags[name]

  return typeof value === 'number' ? value : 0
}

const buildEngine = (typescript: TypeScriptPackage, loaded: Loaded): Engine<NativeNode> => {
  const { owner, sources } = collectSources(loaded.projects)
  const first = loaded.projects[0]

  const checkerOf = (node: NativeNode) => (owner.get(toPosix(node.getSourceFile().fileName)) ?? first)?.checker ?? null

  const aliasFlag = numberFlag(loaded.api.SymbolFlags, 'Alias')

  const describe = (node: NativeNode, read: (checker: NativeChecker) => NativeType | undefined) => {
    const checker = checkerOf(node)
    const type = checker === null ? undefined : read(checker)

    return checker === null || type === undefined ? null : describeType(typeAccess(loaded.api, checker), type)
  }

  const symbolKey = (node: NativeNode) => {
    const checker = checkerOf(node)
    const symbol = checker?.getSymbolAtLocation(node)

    if (checker === null || symbol === undefined) return null


    const target = (symbol.flags & aliasFlag) === 0 ? symbol : checker.getAliasedSymbol(symbol)

    return `native:${String(target.id)}`
  }

  const isAssignable = (from: NativeNode, to: NativeNode | 'context') => {
    const checker = checkerOf(from)
    const source = checker?.getTypeAtLocation(from)
    const target = to === 'context' ? checker?.getContextualType(from) : checker?.getTypeAtLocation(to)

    return checker === null || source === undefined || target === undefined ? null : checker.isTypeAssignableTo(source, target)
  }

  return {
    version: typescript.version,
    api: 'native',
    kinds: loaded.kinds,
    options: first?.parsedCommandLine?.options ?? first?.compilerOptions ?? {},
    sources,
    children: childrenOf,
    field: (node, name) => fieldOf(isNativeNode, node, name),
    items: (node, name) => itemsOf(isNativeNode, node, name),
    start: (node) => node.getStart(),
    end: (node) => node.getEnd(),
    typeOf: (node) => describe(node, (checker) => checker.getTypeAtLocation(node)),
    contextualTypeOf: (node) => describe(node, (checker) => checker.getContextualType(node)),
    isAssignable,
    symbolKey,
    errors: () => errorsOf(loaded),
    close: () => {
      loaded.client.close()
    },
  }
}

export const openNative = async (typescript: TypeScriptPackage, configs: string[]): Promise<Result<Engine<NativeNode>>> => {
  // Outside Windows, TypeScript 7's sync API talks to its server through Node's own pipe handles, which Bun lacks.
  if ('bun' in process.versions && process.platform !== 'win32') return fail(`TypeScript ${typescript.version} (native API) needs Node outside Windows: run this command with node`)

  const api = await importFrom(typescript, ['sync', 'unstable/sync'])
  const ast = await importFrom(typescript, ['ast', 'unstable/ast'])

  if (!isNativeApi(api) || !hasSyntaxKind(ast)) return fail(`TypeScript ${typescript.version} has no API this audit knows (typescript/sync or typescript/unstable/sync)`)


  const kinds = kindsOf(ast.SyntaxKind)

  if (!kinds.ok) return fail(`TypeScript ${typescript.version}: ${kinds.error}`)


  const client = new api.API({ cwd: dirname(configs[0] ?? typescript.dir) })
  const projects = openProjects(client, configs)

  if (projects === null) {
    client.close()

    return fail(`TypeScript ${typescript.version} has no way this audit knows to open a project`)
  }

  return ok(buildEngine(typescript, { api, kinds: kinds.value, projects, client }))
}
