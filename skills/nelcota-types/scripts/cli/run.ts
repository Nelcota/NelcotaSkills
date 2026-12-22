// The audit: open the project with its own TypeScript, walk the files in scope, and turn what the rules saw into a report.

import type { AstNode, Engine, SourceUnit } from '../engine/engine.types.ts'
import { withEngine } from '../engine/load.ts'
import { toPosix } from '../engine/shared.ts'
import { fail, type Result } from '../kit/result.ts'
import { draft, type Draft } from '../rules/context.ts'
import { finishGeneric, newGenericState } from '../rules/generic.ts'
import { auditSource } from '../rules/walk.ts'
import { makeLocator } from './locate.ts'
import type { Plan } from './plan.ts'
import { buildReport, levelOf, type Finding, type Report } from './report.ts'
import { looseCore, missingFlags, withDefaults } from './strict.ts'

const TEST_PATH = /\.(?:test|spec)\.[cm]?tsx?$|\/__tests__\/|\/__mocks__\//

// Code a tool writes: a finding there is fixed in the tool or its config, never in the file.
const GENERATED_PATH = /\.(?:gen|generated)\.[cm]?tsx?$/
const GENERATED_HEADER = /@generated|auto-?generated|automatically generated|do not edit/i
const HEADER_LENGTH = 600

export const isGenerated = (path: string, text: string) => GENERATED_PATH.test(path) || GENERATED_HEADER.test(text.slice(0, HEADER_LENGTH))

const isInScope = (plan: Plan, path: string) => plan.scope.length === 0 || plan.scope.some((scope) => path === scope || path.startsWith(scope.endsWith('/') ? scope : `${scope}/`))

export const isTest = (path: string) => TEST_PATH.test(path)

const skippedOf = <N extends AstNode>(plan: Plan, sources: SourceUnit<N>[]) => {
  const inScope = sources.filter((source) => isInScope(plan, source.path))
  const generated = inScope.filter((source) => isGenerated(source.path, source.text))
  const tests = inScope.filter((source) => !generated.includes(source) && !plan.tests && isTest(source.path))
  const audited = inScope.filter((source) => !generated.includes(source) && !tests.includes(source))

  return { audited, skipped: { tests: tests.length, generated: generated.length } }
}

type Locate = ReturnType<typeof makeLocator>

const toFinding = (locate: Locate, file: { path: string; text: string }, found: Draft): Omit<Finding, 'id'> => ({
  ...locate(file.path, file.text, found.at),
  rule: found.rule,
  level: levelOf(found.rule),
  cause: found.cause,
  root: found.root,
  sites: found.sites,
})

// strict-off points at the tsconfig: the flags are where the fix goes.
const strictFinding = (plan: Plan, options: Record<string, unknown>, locate: Locate) => {
  const loose = looseCore(options)

  if (loose.length === 0) return []


  const cause = `${loose.join(' and ')} ${loose.length === 1 ? 'is' : 'are'} off: types also allow null and undefined, or quietly become any, and nothing reports it`

  return [toFinding(locate, { path: plan.tsconfig, text: '' }, draft('strict-off', 0, cause))]
}

const auditEngine = <N extends AstNode>(plan: Plan, engine: Engine<N>): Report => {
  const locate = makeLocator(plan.cwd)
  const options = withDefaults(engine.options, engine.version)
  const { audited: sources, skipped } = skippedOf(plan, engine.sources)
  const texts = new Map(sources.map((source) => [source.path, source.text]))
  const state = newGenericState()
  const findings = sources.flatMap((source) => auditSource(engine, source, state).map((found) => toFinding(locate, source, found)))

  const site = (at: { path: string; offset: number }) => {
    const where = locate(at.path, texts.get(at.path) ?? '', at.offset)

    return `${where.file}:${String(where.line)}`
  }

  const generic = finishGeneric(state, site).map((entry) => toFinding(locate, { path: entry.path, text: texts.get(entry.path) ?? '' }, entry.draft))

  return buildReport({
    typescript: { version: engine.version, api: engine.api },
    tsconfig: toPosix(plan.tsconfig),
    files: sources.length,
    skipped,
    errors: engine.errors().length,
    missingFlags: missingFlags(options),
    findings: [...strictFinding(plan, options, locate), ...findings, ...generic],
    dependencies: plan.dependencies,
  })
}

// Nothing to read is a wrong folder, a wrong --scope or a project of JavaScript: not a project with nothing wrong.
const nothingRead = (plan: Plan, { files, skipped }: Report) => {
  if (files + skipped.tests + skipped.generated > 0) return null


  return plan.scope.length > 0 ? `no TypeScript file under --scope ${plan.scope.join(', ')}` : `${toPosix(plan.tsconfig)} holds no TypeScript file`
}

export const runAudit = async (plan: Plan): Promise<Result<Report>> => {
  const report = await withEngine(plan.typescript, plan.configs, (engine) => auditEngine(plan, engine))

  if (!report.ok) return report


  const reason = nothingRead(plan, report.value)

  return reason === null ? report : fail(reason)
}
