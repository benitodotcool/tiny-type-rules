// Fails when a commit of a range, or the title of the pull request, is not a conventional commit,
// or when a commit is signed by Claude. Merge commits are only checked for signatures.
// Also fails when the branch of the pull request is not named type/short-summary.
// Usage: node scripts/check-commits.js <base>..<head>, with the title in PR_TITLE and the branch in PR_BRANCH.

import { execFileSync } from 'node:child_process'

import { isBranchName, isSigned, parseCommit, TYPES } from './version.js'

const [range] = process.argv.slice(2)
if (!range) throw new Error('Usage: node scripts/check-commits.js <base>..<head>')

const log = (...options) =>
  execFileSync('git', ['log', ...options, '--format=%B%x00', range], { encoding: 'utf8' })
    .split('\0')
    .slice(0, -1)
    .map((message) => message.trim())

const subjectOf = (message) => message.split('\n', 1)[0]
const list = (messages) => messages.map((message) => `  ${subjectOf(message) || '(empty message)'}`).join('\n')

const titled = log('--no-merges')
if (process.env.PR_TITLE) titled.push(process.env.PR_TITLE)

const wrong = titled.filter((message) => !parseCommit(message))
if (wrong.length > 0) {
  console.error(`Not conventional commits:\n${list(wrong)}`)
  console.error(`\nExpected: type(scope): what changed, with no final period. Types: ${TYPES.join(', ')}.\n`)
  process.exitCode = 1
}

const branch = process.env.PR_BRANCH
if (branch && !isBranchName(branch)) {
  console.error(`Not a valid branch name:\n  ${branch}`)
  console.error(`\nExpected: type/short-summary, lowercase with hyphens, without "claude". Types: ${TYPES.join(', ')}.\n`)
  process.exitCode = 1
}

const signed = log().filter(isSigned)
if (signed.length > 0) {
  console.error(`Signed by Claude:\n${list(signed)}`)
  console.error('\nRemove the Co-Authored-By, Claude-Session and "Generated with Claude Code" lines.')
  process.exitCode = 1
}
