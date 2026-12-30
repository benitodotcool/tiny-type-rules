// The rules of the version number, free of git and files. Used by release.js and check-commits.js.

export const TYPES = ['feat', 'fix', 'perf', 'refactor', 'docs', 'test', 'build', 'ci', 'chore']

/** Reads a commit message, or returns null when it is not a conventional commit. */
export function parseCommit(message) {
  const subject = message.split('\n', 1)[0]
  const match = /^([a-z]+)(?:\([a-z0-9.-]+\))?(!)?: (\S.*)$/.exec(subject)
  if (!match || !TYPES.includes(match[1]) || subject.trimEnd().endsWith('.')) return null
  return { type: match[1], breaking: Boolean(match[2]) || /^BREAKING[ -]CHANGE: /m.test(message) }
}

/** Tells whether a branch is named like a commit, `type/short-summary`, with no mention of Claude. */
export function isBranchName(name) {
  const match = /^([a-z]+)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.exec(name)
  return Boolean(match) && TYPES.includes(match[1]) && !name.includes('claude')
}

const SIGNATURES = [
  /^co-authored-by:\s*(?:claude\s*<|.*@anthropic\.com)/im,
  /^claude-session:/im,
  /generated with \[?claude code/i,
]

/** Tells whether a commit message carries a signature of Claude. */
export function isSigned(message) {
  return SIGNATURES.some((signature) => signature.test(message))
}

/** The part of the version that these commits change, or null without any commit. */
export function bumpFor(messages) {
  const commits = messages.map(parseCommit).filter(Boolean)
  if (commits.some((commit) => commit.breaking)) return 'breaking'
  if (commits.some((commit) => commit.type === 'feat')) return 'minor'
  return messages.length > 0 ? 'patch' : null
}

/** The notes of a version that users will not notice, or '' when one of its commits is for them. */
export function internalNotes(messages) {
  const forUsers = ({ type, breaking }) => breaking || ['feat', 'fix', 'perf', 'revert'].includes(type)
  if (messages.length === 0 || messages.map(parseCommit).filter(Boolean).some(forUsers)) return ''
  const subjects = messages.map((message) => `- ${message.split('\n', 1)[0]}`)
  return `### Internal\n\nNothing changes for users.\n\n${subjects.join('\n')}`
}

/** Tells whether a version comes after another one. */
export function isAfter(version, other) {
  const [a, b] = [version, other].map((text) => text.split('.').map(Number))
  const part = a.findIndex((number, index) => number !== b[index])
  return part !== -1 && a[part] > b[part]
}

/** `breaking` stays in 0.x until someone asks for a `major`. */
export function nextVersion(version, bump) {
  const [major, minor, patch] = version.split('.').map(Number)
  if (bump === 'major' || (bump === 'breaking' && major > 0)) return `${major + 1}.0.0`
  if (bump === 'minor' || bump === 'breaking') return `${major}.${minor + 1}.0`
  if (bump === 'patch') return `${major}.${minor}.${patch + 1}`
  throw new Error(`Unknown bump: ${bump}`)
}

/** Moves the Unreleased notes, or else `fallback`, under the new version. Returns the changelog and those notes. */
export function releaseChangelog(changelog, { version, previousTag, date, repository, fallback = '' }) {
  const match = /^## \[Unreleased\]\n([\s\S]*?)(?=^## \[|^\[[^\]]+\]: |(?![\s\S]))/m.exec(changelog)
  if (!match) throw new Error('CHANGELOG.md has no Unreleased section.')
  const notes = match[1].trim() || fallback
  if (!notes) throw new Error('The Unreleased section of CHANGELOG.md is empty: write what changed for users first.')

  const link = previousTag
    ? `${repository}/compare/${previousTag}...v${version}`
    : `${repository}/releases/tag/v${version}`
  const links = `[Unreleased]: ${repository}/compare/v${version}...HEAD\n[${version}]: ${link}\n`
  const released = changelog
    .replace(match[0], () => `## [Unreleased]\n\n## [${version}] - ${date}\n\n${notes}\n\n`)
    .replace(/^\[Unreleased\]: .*\n?/m, '')
  const footer = /^\[[^\]]+\]: /m.exec(released)
  const text = footer
    ? released.slice(0, footer.index) + links + released.slice(footer.index)
    : `${released.trimEnd()}\n\n${links}`
  return { text, notes }
}

/** The notes of a version that the changelog already dates. */
export function releasedNotes(changelog, version) {
  const start = changelog.indexOf(`## [${version}] - `)
  if (start === -1) throw new Error(`CHANGELOG.md has no ${version} section: run npm run release first.`)
  const section = changelog.slice(changelog.indexOf('\n', start) + 1)
  const end = /^## \[|^\[[^\]]+\]: /m.exec(section)
  return section.slice(0, end?.index).trim()
}
