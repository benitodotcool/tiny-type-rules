# Contributing

Thanks for helping. Issues and pull requests are welcome, in English.

## Setup

Node 22 or later.

```sh
npm install
npm test        # unit tests, straight on the TypeScript sources
npm run check   # typecheck, tests, build, package lint (publint, arethetypeswrong)
```

## Ground rules

- **No runtime dependency.** The package must stay dependency-free and small.
- **Characters, never markup.** Rules only swap characters for their Unicode equivalents. No `<span>`, no soft hyphen, no zero-width character by default: they change what screen readers announce and what people copy.
- **Idempotent.** Fixing already fixed text must not change it. Every rule test also runs twice.
- **Leave machine text alone.** URLs, times, code and attributes must survive untouched. Add a test when a rule could match them.
- **A rule is a setting.** Every behavior lives in a locale config (`src/locales/*.ts`) and can be changed or turned off by users.

## Adding a language

1. Create `src/locales/<code>.ts` exporting a `LocaleConfig`, with a one-line JSDoc naming the reference the rules come from.
2. Register it in `BUILT_IN` (`src/index.ts`) and export it.
3. Add its cases to `test/text.test.js`, with sources for anything debatable in the pull request.

## Commits

Conventional commits: `type(scope): what changed`, imperative, lowercase, no period (`feat(fr): add a space before the percent sign`). Types: feat, fix, perf, refactor, docs, test, build, ci, chore. A breaking change takes a `!` before the colon (`feat(vue)!: …`).

One logical change per commit, with a body only to explain why. No AI signature: no `Co-Authored-By: Claude`, no `Claude-Session`, no "Generated with Claude Code".

The next version is read from these messages, so CI checks the new commits of every pull request, title included, and of every push to `master`.

## Branches

A branch is named like a commit: `type/short-summary`, lowercase with hyphens, with the same types and no mention of Claude (`feat/quality-settings`). CI checks the name on every pull request.

## Pull requests

One subject per pull request, on a branch of its own. The title is a conventional commit. The body says what changes for users, what was tested, and what was not.

A change that users can notice adds a line to the `Unreleased` section of `CHANGELOG.md`, in the same pull request.

## Merging

Every change goes through a pull request, and is merged with a merge commit once CI is green. No review is required: what must not break has a test. Only the owner can merge into `master`, and nobody can force-push or delete it.

A merged branch is deleted at once, on GitHub and locally. Only the branches of work in progress stay.

## Releases

Maintainers only. Versions follow [Semantic Versioning](https://semver.org):

| Commits since the last version | In `0.x` | From `1.0.0` |
| --- | --- | --- |
| `fix`, `perf` (a fix to a wrong output) | patch | patch |
| `feat` (a new rule, setting or language) | minor | minor |
| `!` or `BREAKING CHANGE:` | minor | major |
| `refactor`, `docs`, `test`, `build`, `ci`, `chore` | patch | patch |

Every merge is published: the default branch and npm always hold the same version.

1. At the end of a pull request, run `npm run release` and push its commit. It picks the version from the commits, dates the changelog and makes the `chore(release): vX.Y.Z` commit. Without a `feat`, `fix`, `perf` or breaking change, it writes the notes itself. Add `-- major` to go to `1.0.0`. CI refuses a pull request that does not raise the version.
2. Merge it. The `Publish` workflow tests, tags the version, publishes to npm with provenance and creates the GitHub release. If it fails, re-run its failed jobs: it publishes the version already tagged.

When another pull request was merged first, drop the release commit, rebase, and run `npm run release` again. The same goes for a commit added after it.

A contributor from outside can leave the version out: a maintainer adds it before the merge.

`npm run release -- --dry-run` shows the next version and its notes without changing anything.

npm trusts this workflow for the package: the setting is on npmjs.com, in the package settings (organization `brun-network`, repository `tiny-type-rules`, workflow `publish.yml`, no environment). No token is stored.
