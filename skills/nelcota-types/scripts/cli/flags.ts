// The cost of each strict flag the project leaves off: the project is checked again with the flag on, through a
// tsconfig beside the real one that extends it, and the new errors are counted. The temporary files are always removed.

import { rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'

import type { Diagnostic } from '../engine/engine.types.ts'
import { withEngine } from '../engine/load.ts'
import { toPosix } from '../engine/shared.ts'
import { fail, ok, type Result } from '../kit/result.ts'
import type { Plan } from './plan.ts'
import { missingFlags, STRICT_FLAGS, withDefaults } from './strict.ts'

// Two tsconfig files often share a folder (Vite's app and node), and two audits may run at once: a name for each.
const tempName = (index: number) => `tsconfig.nelcota-types-${String(process.pid)}-${String(index)}.json`

export type FlagCost = { flag: string; catches: string; errors: number; files: string[] }

export type FlagsReport = {
  tool: 'nelcota-types/flags'
  typescript: string
  tsconfig: string
  // Type errors with the project as it is.
  baseline: number
  flags: FlagCost[]
}

type Checked = { errors: Diagnostic[]; options: Record<string, unknown>; files: number }

const check = (plan: Plan, configs: string[]) => withEngine(plan.typescript, configs, (engine): Checked => ({ errors: engine.errors(), options: withDefaults(engine.options, engine.version), files: engine.sources.length }))

const perFile = (errors: Diagnostic[]) => {
  const counts = new Map<string, number>()

  for (const error of errors) counts.set(error.file ?? '', (counts.get(error.file ?? '') ?? 0) + 1)

  return counts
}

// Files where the flag added errors, relative to where the command runs.
const filesWithMore = (plan: Plan, before: Diagnostic[], after: Diagnostic[]) => {
  const old = perFile(before)

  return [...perFile(after)].filter(([file, count]) => file !== '' && count > (old.get(file) ?? 0)).map(([file]) => toPosix(relative(plan.cwd, file)))
}

const withFlagOn = async (plan: Plan, flag: string) => {
  const temps = plan.configs.map((config, index) => join(dirname(config), tempName(index)))

  try {
    plan.configs.forEach((config, index) => {
      writeFileSync(temps[index] ?? '', JSON.stringify({ extends: `./${basename(config)}`, compilerOptions: { [flag]: true } }))
    })

    return await check(plan, temps)
  } finally {
    for (const temp of temps) rmSync(temp, { force: true })
  }
}

const measure = async (plan: Plan, baseline: Checked, flag: string): Promise<Result<FlagCost>> => {
  const checked = await withFlagOn(plan, flag)

  if (!checked.ok) return fail(checked.error)


  const catches = STRICT_FLAGS.find((entry) => entry.name === flag)?.catches ?? ''
  const added = checked.value.errors.length - baseline.errors.length

  return ok({ flag, catches, errors: Math.max(0, added), files: filesWithMore(plan, baseline.errors, checked.value.errors) })
}

export const runFlags = async (plan: Plan): Promise<Result<FlagsReport>> => {
  const baseline = await check(plan, plan.configs)

  if (!baseline.ok) return fail(baseline.error)

  if (baseline.value.files === 0) return fail(`${toPosix(plan.tsconfig)} holds no TypeScript file`)


  const costs: FlagCost[] = []

  for (const flag of missingFlags(baseline.value.options)) {
    const cost = await measure(plan, baseline.value, flag)

    if (!cost.ok) return fail(cost.error)

    costs.push(cost.value)
  }

  return ok({ tool: 'nelcota-types/flags', typescript: plan.typescript.version, tsconfig: toPosix(plan.tsconfig), baseline: baseline.value.errors.length, flags: costs })
}

export const flagsText = (report: FlagsReport) => {
  const head = `TypeScript ${report.typescript} · ${String(report.baseline)} type error(s) now`

  if (report.flags.length === 0) return `${head} · every recommended strict flag is on`


  const lines = report.flags.map((cost) => `  ${cost.flag}: +${String(cost.errors)} error(s) in ${String(cost.files.length)} file(s) · catches ${cost.catches}`)

  return [head, ...lines].join('\n')
}
