# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- French and English rules, on by default: spaces before punctuation, quotes and apostrophes, ellipsis.
- Opt-in rules: thousands separators, number and unit, abbreviations, dashes, last-word widows, literal replacements.
- `fixText`, `fixParts`, `fixHtml`, `fixPortableText`, `fixElement`, `watchElement` and the `tiny-type-rules/rehype` plugin.
- `createTypo` to set a default locale, override any setting per language, define regional variants and add languages.
- Scoping through `lang`, `data-ttr-lang`, `data-ttr-prevent` and `data-ttr`, in HTML and in the framework integrations.
- Next.js and React: a JSX runtime (`"jsxImportSource": "tiny-type-rules/react"`) and `TTRProvider` fix every text while rendering, in Server and Client Components, with one language per request.
- Next.js: `withTTR` from `tiny-type-rules/next` sets the language and settings in `next.config`. A site in one language needs no `TTRProvider`, and `PortableText` and `next/link` stay fixed after a click on a link.
- Nuxt and Vue: the `tiny-type-rules/nuxt` module and `ttrTransform` fix every template text while rendering, follow `@nuxtjs/i18n`, and take their settings under `ttr` in `nuxt.config`.
- Injected HTML and Portable Text passed as `value` are fixed before they render; `useTTR()` for any other text; an optional `auto` mode for the browser.

### Fixed

- Next.js: text of a Server Component stayed as written under an async layout, and after every navigation through a link.
- Next.js: the code inside `next/script` had its quotes and spaces changed, which broke it.
- React: a build error on an element with a `key` after a spread (`<li {...props} key={id}>`), and errors logged in development by JSX inside `useMemo` or `useState`, or by several children under a `lang`.
- React: a nested `TTRProvider` applies to the children written right inside it.
- React 18: text was not fixed at all.
- React and Vue: punctuation right before `<br>`, an image or a component (`Oui !<br>`), and settings that leaked between two providers or two apps.
- Vue: a bound language (`:lang="post.lang"`), `data-ttr-lang` next to `data-ttr`, and a `lang` inside a prevented component.
- Punctuation right before inline code, a possessive after a quoted title (`"Hamlet"'s`), languages that open and close quotes with the same mark, and double spaces around numbers and dashes.
- `watchElement` and `fixElement` no longer rewrite editable content while someone types in it.
