/** The public repository the skills CLI clones; it finds each skill in skills/<name>/. */
const SKILLS_REPOSITORY = 'Nelcota/NelcotaSkills'

export const REPOSITORY_URL = `https://github.com/${SKILLS_REPOSITORY}`

/**
 * The skills CLI line that installs one skill in the current project. Without an agent, the CLI
 * asks which assistants to install to; with one, it goes straight to that assistant's folder.
 */
export const installCommand = (name: string, agent?: string) => {
  const command = `npx skills add ${SKILLS_REPOSITORY} --skill ${name}`

  if (agent === undefined) return command

  return `${command} -a ${agent}`
}

/** The raw SKILL.md of a skill in the public repository, the full instructions an assistant reads. */
export const skillSourceUrl = (name: string) => {
  return `https://raw.githubusercontent.com/${SKILLS_REPOSITORY}/main/skills/${encodeURIComponent(name)}/SKILL.md`
}
