// Fails when a commit of a range, or the title of the pull request, is not a conventional commit.
// Usage: node scripts/check-commits.js <base>..<head>, with the title in PR_TITLE.

import { execFileSync } from 'node:child_process'

import { parseCommit, TYPES } from './version.js'

const [range] = process.argv.slice(2)
if (!range) throw new Error('Usage: node scripts/check-commits.js <base>..<head>')

const subjects = execFileSync('git', ['log', '--no-merges', '--format=%s', range], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)
if (process.env.PR_TITLE) subjects.push(process.env.PR_TITLE)

const wrong = subjects.filter((subject) => !parseCommit(subject))
if (wrong.length > 0) {
  console.error(`Not conventional commits:\n${wrong.map((subject) => `  ${subject}`).join('\n')}`)
  console.error(`\nExpected: type(scope): what changed, with no final period. Types: ${TYPES.join(', ')}.`)
  process.exitCode = 1
}
