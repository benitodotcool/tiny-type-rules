// Prepares a release: picks the version from the commits, dates the changelog and commits.
// Nothing is pushed, tagged or published here. Usage: node scripts/release.js [auto|patch|minor|major] [--dry-run]
// Run it last in every pull request: each merge publishes the version it brings.
// `--notes` only prints the notes of the current version, for the Publish workflow.
// `--check <ref>` only fails when the version is not above the one of <ref>, for the CI of pull requests.

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

import { bumpFor, internalNotes, isAfter, nextVersion, releaseChangelog, releasedNotes } from './version.js'

const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8' }).trim()

function release(asked, dryRun) {
  if (!['auto', 'patch', 'minor', 'major'].includes(asked)) throw new Error(`Unknown bump: ${asked}`)
  if (!dryRun && run('git', 'status', '--porcelain')) throw new Error('Commit or stash your changes first.')

  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const currentTag = `v${pkg.version}`
  const previousTag = run('git', 'tag', '--list', currentTag)
  // Before the first release there is no tag, and every commit counts.
  if (!previousTag && pkg.version !== '0.0.0') {
    throw new Error(`The tag ${currentTag} is missing. Run: git fetch --tags`)
  }

  const range = previousTag ? `${previousTag}..HEAD` : 'HEAD'
  const messages = run('git', 'log', '--no-merges', '--format=%B%x00', range).split('\0').map((text) => text.trim()).filter(Boolean)
  const bump = asked === 'auto' ? bumpFor(messages) : asked
  if (!bump) throw new Error('Nothing to release: no commit since the last version.')

  const version = nextVersion(pkg.version, bump)
  const { text, notes } = releaseChangelog(readFileSync('CHANGELOG.md', 'utf8'), {
    version,
    previousTag,
    date: new Date().toISOString().slice(0, 10),
    repository: pkg.homepage.replace(/#.*$/, ''),
    fallback: internalNotes(messages),
  })
  console.log(`${pkg.version} -> ${version}\n\n${notes}`)
  if (dryRun) return

  run('npm', 'version', version, '--no-git-tag-version')
  writeFileSync('CHANGELOG.md', text)
  // The tree was clean: this holds the files above, and what a `version` script of the package adds.
  run('git', 'commit', '--all', '-m', `chore(release): v${version}`)
}

function check(ref) {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const base = JSON.parse(run('git', 'show', `${ref}:package.json`)).version
  // The first version is published by hand.
  if (base === '0.0.0' || isAfter(version, base)) return
  throw new Error(`The version is ${version}, and ${base} is already merged. Every merge is published: run npm run release, and push its commit.`)
}

try {
  const args = process.argv.slice(2)
  if (args.includes('--notes')) {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
    console.log(releasedNotes(readFileSync('CHANGELOG.md', 'utf8'), version))
  } else if (args[0] === '--check') check(args[1])
  else release(args.find((arg) => !arg.startsWith('--')) ?? 'auto', args.includes('--dry-run'))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
