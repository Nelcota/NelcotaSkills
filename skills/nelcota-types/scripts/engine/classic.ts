// TypeScript 5 and 6: the classic compiler API, a program and a type checker per tsconfig, in this process.

import { createRequire } from 'node:module'
import { join } from 'node:path'

import { fail, isRecord, ok, type Result } from '../kit/result.ts'
import { describeType, type TypeAccess } from './describe.ts'
import type { AstNode, Diagnostic, Engine, Kinds, SourceUnit } from './engine.types.ts'
import type { TypeScriptPackage } from './load.ts'
import { fieldOf, isSourcePath, itemsOf, kindsOf, toPosix } from './shared.ts'

type ClassicType = { flags: number; value?: unknown; intrinsicName?: string; types?: readonly ClassicType[]; objectFlags?: number }

type ClassicNode = AstNode & {
  pos: number
  getStart: () => number
  getEnd: () => number
  getSourceFile: () => { fileName: string }
}

type ClassicSymbol = { flags: number; declarations?: readonly ClassicNode[] }

type ClassicChecker = {
  getTypeAtLocation: (node: ClassicNode) => ClassicType
  getContextualType: (node: ClassicNode) => ClassicType | undefined
  isTypeAssignableTo: (source: ClassicType, target: ClassicType) => boolean
  typeToString: (type: ClassicType) => string
  getSymbolAtLocation: (node: ClassicNode) => ClassicSymbol | undefined
  getAliasedSymbol: (symbol: ClassicSymbol) => ClassicSymbol
  getTypeArguments: (type: ClassicType) => readonly ClassicType[]
}

type ClassicFile = ClassicNode & { text: string; fileName: string }

type ClassicProgram = {
  getSourceFiles: () => readonly ClassicFile[]
  getTypeChecker: () => ClassicChecker
}

type ClassicDiagnostic = { file?: { fileName: string } | undefined; code: number; category: number }

type ParsedConfig = { fileNames: string[]; options: Record<string, unknown>; errors: readonly ClassicDiagnostic[] }

type ClassicTs = {
  SyntaxKind: Record<string, unknown>
  TypeFlags: Record<string, unknown>
  ObjectFlags: Record<string, unknown>
  SymbolFlags: Record<string, unknown>
  DiagnosticCategory: Record<string, unknown>
  sys: Record<string, unknown>
  forEachChild: (node: ClassicNode, visit: (child: ClassicNode) => undefined) => undefined
  getParsedCommandLineOfConfigFile: (path: string, options: Record<string, unknown>, host: Record<string, unknown>) => ParsedConfig | undefined
  createProgram: (options: { rootNames: string[]; options: Record<string, unknown> }) => ClassicProgram
  getPreEmitDiagnostics: (program: ClassicProgram) => readonly ClassicDiagnostic[]
}

// The main module of a 5.x or 6.x typescript package: the version gate chose it, these functions confirm it.
const isClassicTs = (value: unknown): value is ClassicTs =>
  isRecord(value) &&
  typeof value['createProgram'] === 'function' &&
  typeof value['forEachChild'] === 'function' &&
  typeof value['getParsedCommandLineOfConfigFile'] === 'function' &&
  isRecord(value['TypeFlags']) &&
  isRecord(value['SyntaxKind'])

const isClassicNode = (value: unknown): value is ClassicNode =>
  typeof value === 'object' && value !== null && typeof Reflect.get(value, 'kind') === 'number' && typeof Reflect.get(value, 'getStart') === 'function'

const numberFlag = (flags: Record<string, unknown>, name: string) => {
  const value = flags[name]

  return typeof value === 'number' ? value : 0
}

const typeAccess = (ts: ClassicTs, checker: ClassicChecker): TypeAccess<ClassicType> => {
  const objectFlag = numberFlag(ts.TypeFlags, 'Object')
  const referenceFlag = numberFlag(ts.ObjectFlags, 'Reference')

  return {
    flags: ts.TypeFlags,
    flagsOf: (type) => type.flags,
    valueOf: (type) => type.value,
    intrinsicNameOf: (type) => type.intrinsicName ?? null,
    members: (type) => (type.flags & numberFlag(ts.TypeFlags, 'Union')) === 0 ? null : (type.types ?? []),
    typeArguments: (type) => ((type.flags & objectFlag) !== 0 && ((type.objectFlags ?? 0) & referenceFlag) !== 0 ? checker.getTypeArguments(type) : []),
    text: (type) => checker.typeToString(type),
  }
}

type Project = { program: ClassicProgram; checker: ClassicChecker; options: Record<string, unknown> }

const parseConfig = (ts: ClassicTs, path: string): Result<Project> => {
  const errors: string[] = []
  const host = { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => errors.push(path) }
  const parsed = ts.getParsedCommandLineOfConfigFile(path, {}, host)

  if (parsed === undefined || errors.length > 0) return fail(`cannot read ${path}`)


  const program = ts.createProgram({ rootNames: parsed.fileNames, options: parsed.options })

  return ok({ program, checker: program.getTypeChecker(), options: parsed.options })
}

const collectSources = (projects: Project[]) => {
  const owner = new Map<string, Project>()
  const sources: SourceUnit<ClassicNode>[] = []

  for (const project of projects) {
    for (const file of project.program.getSourceFiles()) {
      const path = toPosix(file.fileName)

      if (!isSourcePath(path) || owner.has(path)) continue

      owner.set(path, project)
      sources.push({ path, root: file, text: file.text })
    }
  }

  return { owner, sources }
}

const childrenOf = (ts: ClassicTs) => (node: ClassicNode) => {
  const found: ClassicNode[] = []

  ts.forEachChild(node, (child) => {
    found.push(child)
  })

  return found
}

const errorsOf = (ts: ClassicTs, projects: Project[]): Diagnostic[] => {
  const error = ts.DiagnosticCategory['Error']
  const all = projects.flatMap((project) => ts.getPreEmitDiagnostics(project.program))

  return all.filter((diagnostic) => diagnostic.category === error).map((diagnostic) => ({ file: diagnostic.file === undefined ? null : toPosix(diagnostic.file.fileName), code: diagnostic.code }))
}

// Programs of different tsconfig files hold different symbol objects for one declaration; its place is the same.
const declarationKey = (symbol: ClassicSymbol) => {
  const declaration = symbol.declarations?.[0]

  return declaration === undefined ? null : `classic:${toPosix(declaration.getSourceFile().fileName)}:${String(declaration.pos)}`
}

const buildEngine = (ts: ClassicTs, typescript: TypeScriptPackage, input: { kinds: Kinds; projects: Project[] }): Engine<ClassicNode> => {
  const { owner, sources } = collectSources(input.projects)
  const first = input.projects[0]

  const checkerOf = (node: ClassicNode) => (owner.get(toPosix(node.getSourceFile().fileName)) ?? first)?.checker ?? null

  const aliasFlag = numberFlag(ts.SymbolFlags, 'Alias')

  const describe = (node: ClassicNode, read: (checker: ClassicChecker) => ClassicType | undefined) => {
    const checker = checkerOf(node)
    const type = checker === null ? undefined : read(checker)

    return checker === null || type === undefined ? null : describeType(typeAccess(ts, checker), type)
  }

  const symbolKey = (node: ClassicNode) => {
    const checker = checkerOf(node)
    const symbol = checker?.getSymbolAtLocation(node)

    if (checker === null || symbol === undefined) return null


    return declarationKey((symbol.flags & aliasFlag) === 0 ? symbol : checker.getAliasedSymbol(symbol))
  }

  const isAssignable = (from: ClassicNode, to: ClassicNode | 'context') => {
    const checker = checkerOf(from)

    if (checker === null) return null


    const target = to === 'context' ? checker.getContextualType(from) : checker.getTypeAtLocation(to)

    return target === undefined ? null : checker.isTypeAssignableTo(checker.getTypeAtLocation(from), target)
  }

  return {
    version: typescript.version,
    api: 'classic',
    kinds: input.kinds,
    options: first?.options ?? {},
    sources,
    children: childrenOf(ts),
    field: (node, name) => fieldOf(isClassicNode, node, name),
    items: (node, name) => itemsOf(isClassicNode, node, name),
    start: (node) => node.getStart(),
    end: (node) => node.getEnd(),
    typeOf: (node) => describe(node, (checker) => checker.getTypeAtLocation(node)),
    contextualTypeOf: (node) => describe(node, (checker) => checker.getContextualType(node)),
    isAssignable,
    symbolKey,
    errors: () => errorsOf(ts, input.projects),
    close: () => undefined,
  }
}

export const openClassic = async (typescript: TypeScriptPackage, configs: string[]): Promise<Result<Engine<ClassicNode>>> => {
  const require = createRequire(join(typescript.dir, 'package.json'))
  const ts: unknown = await Promise.resolve(require(typescript.dir))

  if (!isClassicTs(ts)) return fail(`TypeScript ${typescript.version} has no compiler API this audit knows`)


  const kinds = kindsOf(ts.SyntaxKind)

  if (!kinds.ok) return fail(`TypeScript ${typescript.version}: ${kinds.error}`)


  const projects: Project[] = []

  for (const config of configs) {
    const project = parseConfig(ts, config)

    if (!project.ok) return fail(project.error)

    projects.push(project.value)
  }

  return ok(buildEngine(ts, typescript, { kinds: kinds.value, projects }))
}
