import { cachedParts, cachedValue } from '../cache.ts'
import { createTypo, type Typo, type TypoOptions } from '../index.ts'
import { BREAK, enter, INLINE, OPAQUE, type Scope } from '../scope.ts'
import { withDefaults } from './defaults.ts'

/** What `TTRProvider` takes: the default language and per-language settings. */
export type Settings = Pick<TypoOptions, 'locale' | 'locales'>

export type Props = Record<string, unknown>
export type Jsx = (type: unknown, props: Props, key?: unknown, ...rest: unknown[]) => unknown

const fixers = new Map<string, Typo>()

/** A fixer with these settings, memoized, bound to their default language. */
export function fixerFor(settings: Settings | undefined): Typo {
  const key = JSON.stringify(settings ?? null)
  let typo = fixers.get(key)
  if (!typo) fixers.set(key, (typo = createTypo({ locale: settings?.locale, locales: settings?.locales })))
  return typo
}

/** What a runtime knows while it creates an element. */
export interface Env {
  /** Settings of the nearest provider, or those of `next.config`; undefined when none is known. */
  settings: Settings | undefined
  /** The `TTRProvider` of this side, server or client. */
  provider: unknown
  /** Client Component that creates an element later, in the browser or during SSR, where the settings are known. */
  deferred?: unknown
}

const CLIENT_REFERENCE = Symbol.for('react.client.reference')
const isClientReference = (type: unknown): type is { $$id?: unknown } =>
  typeof type === 'function' && (type as { $$typeof?: unknown }).$$typeof === CLIENT_REFERENCE

/** `next/script`: its text is JavaScript. Next marks the component; on the server only its module path shows. */
function isNextScript(type: unknown): boolean {
  if (isClientReference(type)) return /next[\\/]dist[\\/](?:esm[\\/])?client[\\/]script\b/.test(String(type.$$id))
  return typeof type === 'function' && '__nextScript' in type
}

const isElement = (node: unknown): node is object => typeof node === 'object' && node !== null && '$$typeof' in node

/** Whether a node is an HTML element that is not inline, such as `<br />`. */
function isBreak(node: unknown): boolean {
  if (!isElement(node)) return false
  const type = written.get(node)?.type ?? (node as { type?: unknown }).type
  return typeof type === 'string' && !INLINE.has(type)
}

function fixChildren(typo: Typo, children: unknown, locale: string): unknown {
  const parts: string[] = []
  let hasText = false
  const collect = (node: unknown): void => {
    if (typeof node === 'string' || typeof node === 'number') {
      hasText = true
      parts.push(String(node))
    } else if (Array.isArray(node)) node.forEach(collect)
    else if (node != null && typeof node !== 'boolean') parts.push(isBreak(node) ? BREAK : OPAQUE)
  }
  collect(children)
  if (!hasText) return children
  const fixed = cachedParts(typo, parts, locale)
  let i = 0
  let changed = false
  const rebuild = (node: unknown): unknown => {
    if (typeof node === 'string' || typeof node === 'number') {
      const text = fixed[i++]!
      if (text === String(node)) return node
      changed = true
      return text
    }
    if (Array.isArray(node)) return node.map(rebuild)
    if (node != null && typeof node !== 'boolean') i++
    return node
  }
  const out = rebuild(children)
  return changed ? out : children
}

/** Whether `fixProps` has something to fix in an element created with these props. */
function hasText(type: unknown, props: Props): boolean {
  const text = (node: unknown): boolean =>
    typeof node === 'string' ? /\S/.test(node) : Array.isArray(node) && node.some(text)
  return text(props.children) || (typeof type === 'string' ? !!props.dangerouslySetInnerHTML : Array.isArray(props.value))
}

function fixProps(settings: Settings | undefined, type: unknown, props: Props, scope: Scope): Props {
  const locale = scope.locale
  if (scope.skip || !locale) return props
  const typo = fixerFor(settings)
  let out = props
  const html = props.dangerouslySetInnerHTML as { __html?: unknown } | undefined
  if (typeof type === 'string' && typeof html?.__html === 'string') {
    out = { ...out, dangerouslySetInnerHTML: { __html: typo.html(html.__html, locale) } }
  }
  const value = cachedValue(typo, props.value, locale)
  if (value !== props.value) out = { ...out, value }
  const children = props.children
  if (children != null && typeof children !== 'function') {
    const fixed = fixChildren(typo, children, locale)
    if (fixed !== children) out = { ...out, children: fixed }
  }
  return out
}

// Elements this runtime made, with the function and props that made them, so a scope set by an
// ancestor (`lang`, `data-ttr-prevent`) can fix them again: JSX builds children first.
const written = new WeakMap<object, { jsx: Jsx; type: unknown; props: Props; key: unknown; rest: unknown[] }>()

function restore(env: Env, node: unknown, scope: Scope): unknown {
  if (Array.isArray(node)) return node.map((child) => restore(env, child, scope))
  const original = isElement(node) ? written.get(node) : undefined
  return original ? build(original.jsx, env, original.type, original.props, original.key, original.rest, scope) : node
}

/** Creates an element with its text fixed, the way React's own `jsx` would create it. */
export function build(
  jsx: Jsx,
  env: Env,
  type: unknown,
  props: Props,
  key: unknown,
  rest: unknown[],
  inherited?: Scope,
): unknown {
  const base = inherited ?? { name: '', depth: 0, skip: false, locale: env.settings?.locale }
  const attr = (name: string) => {
    const value = props?.[name]
    return value == null || value === false ? null : String(value)
  }
  let scope = (props && enter(typeof type === 'string' ? type : '', attr, base)) ?? base
  if (isNextScript(type)) scope = { ...scope, skip: true }
  // The provider's own children were created before it: they take its settings, not those around it.
  if (type === env.provider && props) {
    const settings = withDefaults(props as Settings)
    env = { ...env, settings, deferred: undefined }
    scope = { ...scope, locale: settings.locale }
  }
  let next = props
  if (props && 'children' in props && (inherited || scope !== base)) {
    next = { ...props, children: restore(env, props.children, scope) }
  }
  const defer =
    env.deferred &&
    !scope.skip &&
    !scope.locale &&
    (typeof type === 'string' || isClientReference(type)) &&
    next &&
    hasText(type, next)
  if (next && !defer) next = fixProps(env.settings, type, next, scope)
  const element = defer ? jsx(env.deferred, { type, props: next }, key, ...rest) : jsx(type, next, key, ...rest)
  if (props && isElement(element)) written.set(element, { jsx, type, props, key, rest })
  return element
}
