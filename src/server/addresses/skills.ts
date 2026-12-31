import { findByToken } from '#server/devices'
import { listSkillVersions, readSkillFiles } from '#server/skills'

import { answerJson, answerNothing } from './answers.ts'

const findDevice = async ({ headers }: Request) => {
  const token = /^Bearer (\S+)$/.exec(headers.get('authorization') ?? '')?.[1]

  return token === undefined ? null : findByToken(token)
}

/** What a connected computer may have today. */
export const answerSkills = async (request: Request) => {
  const device = await findDevice(request)

  if (device === null) return answerJson({ error: 'disconnected' }, 401)

  return answerJson({ skills: await listSkillVersions(device.userId) })
}

export const answerSkill = async (request: Request, name: string) => {
  const device = await findDevice(request)

  if (device === null) return answerJson({ error: 'disconnected' }, 401)

  const skill = await readSkillFiles(device.userId, name)

  return skill === null ? answerNothing() : answerJson(skill)
}
