import { getCurrentInstance, hasInjectionContext, inject, toDisplayString, type App, type InjectionKey } from 'vue'

import { cachedParts, cachedValue } from '../cache.ts'
import { createTypo, type Typo, type TypoOptions } from '../index.ts'
import { BREAK, INLINE, OPAQUE, SKIP } from '../scope.ts'
import type { DomNode } from '../tree.ts'

export type TTRPluginOptions = TypoOptions & {
  /** Also fixes the whole page in the browser once the app is mounted, and keeps it fixed. */
  auto?: boolean
  /** Current language, read on every render: a reactive source (i18n) switches the rules live. */
  getLocale?: () => string | undefined
}

const TTR_KEY: InjectionKey<Typo> = Symbol('tiny-type-rules')
const builtIn = createTypo()

/** The fixer of `TTRPlugin`, bound to the current language, for text the templates do not show. */
export const useTTR = (): Typo => (hasInjectionContext() ? inject(TTR_KEY, builtIn) : builtIn)

type Scope = { skip: boolean; locale?: string }
type Props = Record<string, unknown> | null | undefined

const has = (props: Props, name: string) => props?.[name] != null && props[name] !== false
/** Scope set on the components around the current render (`<Card lang="en">`), innermost first. */
function runtimeScope(fallback: string | undefined): Scope {
  let locale: string | undefined
  let skip: boolean | undefined
  // The innermost language and the innermost on/off switch win, each on its own.
  for (let instance = getCurrentInstance(); instance; instance = instance.parent) {
    const props = instance.vnode.props
    if (skip === undefined && has(props, 'data-ttr')) skip = false
    if (skip === undefined && has(props, 'data-ttr-prevent')) skip = true
    const lang = props?.['data-ttr-lang'] ?? props?.lang
    if (typeof lang === 'string') locale ??= lang
  }
  return { skip: skip ?? false, locale: locale ?? fallback }
}

/** `app.use(TTRPlugin, { locale: 'fr' })`: lets the `ttrTransform` templates fix their text. */
export const TTRPlugin = {
  install(app: App, options: TTRPluginOptions = {}) {
    const fixer = createTypo({ locales: options.locales })
    const current = () => options.getLocale?.() ?? options.locale
    // `local`: a language set in the template. `on`: `data-ttr` in the template, whatever is around the component.
    const scope = (local?: string, on = false): Scope => {
      const { skip, locale } = runtimeScope(current())
      return { skip: skip && !on, locale: typeof local === 'string' ? local : locale }
    }

    // Interpolated objects and arrays render as JSON: a word to the rules, left as is.
    const isText = (piece: unknown) => typeof piece === 'string' || typeof piece === 'number'
    app.config.globalProperties.$ttr = (pieces: unknown[], index: number, local?: string, on?: boolean) => {
      const piece = pieces[index]
      const { skip, locale } = scope(local, on)
      if (skip || !locale || !isText(piece)) return toDisplayString(piece)
      const texts = pieces.map((p) => (p == null ? '' : isText(p) ? String(p) : OPAQUE))
      return cachedParts(fixer, texts, locale)[index]
    }
    app.config.globalProperties.$ttrHtml = (html: unknown, local?: string, on?: boolean) => {
      const { skip, locale } = scope(local, on)
      return skip || !locale || typeof html !== 'string' ? html : fixer.html(html, locale)
    }
    app.config.globalProperties.$ttrValue = (value: unknown, local?: string, on?: boolean) => {
      const { skip, locale } = scope(local, on)
      return skip || !locale ? value : cachedValue(fixer, value, locale)
    }

    const bound = Object.fromEntries(
      Object.entries(fixer).map(([name, method]) => [
        name,
        (input: unknown, locale?: string) => (method as (a: unknown, b?: string) => unknown)(input, locale ?? current()),
      ]),
    ) as unknown as Typo
    app.provide(TTR_KEY, bound)

    const body = (globalThis as { document?: { body: DomNode } }).document?.body
    if (!options.auto || !body) return
    const mount = app.mount
    app.mount = (...args: Parameters<typeof mount>) => {
      const vm = mount(...args)
      fixer.watch(body, current())
      return vm
    }
  },
}

// Template AST node types and element kinds, from @vue/compiler-core.
const ELEMENT = 1
const TEXT = 2
const COMMENT = 3
const SIMPLE_EXPRESSION = 4
const INTERPOLATION = 5
const ATTRIBUTE = 6
const DIRECTIVE = 7
const COMPONENT = 1
const ELEMENT_TAG = 0

type Node = {
  type: number
  tag?: string
  tagType?: number
  content?: unknown
  loc: unknown
  props?: Prop[]
  children?: Node[]
}
type Prop = { type: number; name: string; modifiers?: unknown[]; loc?: unknown; value?: { content: string }; arg?: { content?: string }; exp?: { content: string; ast?: unknown } }
/** `locale`: the source of a JS expression, set once the template names a language. `on`: under a `data-ttr`. */
type Compiled = { skip: boolean; on: boolean; locale?: string }

const expression = (content: string, loc: unknown) => ({ type: SIMPLE_EXPRESSION, content, isStatic: false, constType: 0, loc })
const isBind = (prop: Prop, name: string) => prop.type === DIRECTIVE && prop.name === 'bind' && prop.arg?.content === name
/** The expression a `v-bind` gives its argument, `:lang` alone being short for `:lang="lang"`. */
const bound = (prop: Prop) =>
  prop.exp?.content ?? prop.arg!.content!.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())

const isLiteral = (source: string) => source.startsWith('"')

/** Source of the language an element sets, static (`lang="en"`) or bound (`:lang="post.lang"`). */
function langOf(node: Node): string | undefined {
  for (const name of ['data-ttr-lang', 'lang']) {
    for (const prop of node.props ?? []) {
      if (prop.type === ATTRIBUTE && prop.name === name && prop.value) return JSON.stringify(prop.value.content)
      if (isBind(prop, name)) return `(${bound(prop)})`
    }
  }
  return undefined
}

function compiledScope(node: Node, parent: Compiled): Compiled {
  const has = (name: string) => !!node.props?.some((p) => p.type === ATTRIBUTE && p.name === name)
  const lang = langOf(node)
  // A bound language may be missing at runtime: the one around it applies.
  const locale = lang && !isLiteral(lang) && parent.locale ? `(${lang} ?? ${parent.locale})` : (lang ?? parent.locale)
  if (has('data-ttr')) return { skip: false, on: true, locale }
  // A Vue `<template>` (v-if, v-for, slots) only groups nodes: it is no HTML template element.
  // Nuxt's `<Script>` and `<Style>` hold code, like the elements they render.
  const tag = node.tagType === ELEMENT_TAG || /^(Script|Style)$/.test(node.tag ?? '') ? (node.tag ?? '').toLowerCase() : ''
  const prevent = has('data-ttr-prevent') || SKIP.has(tag)
  return { skip: parent.skip || prevent, on: parent.on && !prevent, locale }
}

function visit(node: Node, scope: Compiled): void {
  const local = `${scope.locale ?? 'undefined'}, ${scope.on}`
  if (node.type === ELEMENT && node.tagType === COMPONENT) {
    // Hand the template's scope to the component, whose own text is fixed in its own template.
    const names = new Set(node.props?.map((p) => (p.type === DIRECTIVE && p.name === 'bind' ? p.arg?.content : p.name)))
    const flag = (name: string) => node.props!.push({ type: ATTRIBUTE, name, value: undefined, loc: node.loc })
    if (scope.skip && !names.has('data-ttr-prevent') && !names.has('data-ttr')) flag('data-ttr-prevent')
    if (scope.on && !names.has('data-ttr-prevent') && !names.has('data-ttr')) flag('data-ttr')
    if (!scope.skip && scope.locale && !names.has('lang') && !names.has('data-ttr-lang')) {
      node.props!.push(
        isLiteral(scope.locale)
          ? { type: ATTRIBUTE, name: 'data-ttr-lang', value: { content: JSON.parse(scope.locale) as string }, loc: node.loc }
          : ({
              type: DIRECTIVE,
              name: 'bind',
              arg: { ...expression('data-ttr-lang', node.loc), isStatic: true, constType: 3 },
              exp: expression(scope.locale, node.loc),
              modifiers: [],
              loc: node.loc,
            } as Prop),
      )
    }
  }
  const children = node.children ?? []
  for (const child of children) if (child.type === ELEMENT) visit(child, compiledScope(child, scope))
  if (scope.skip) return

  for (const prop of node.props ?? []) {
    if (prop.type !== DIRECTIVE) continue
    const wrap =
      prop.name === 'html' ? '$ttrHtml' : isBind(prop, 'value') && node.tagType === COMPONENT ? '$ttrValue' : ''
    if (!wrap || (!prop.exp && !prop.arg)) continue
    prop.exp ??= expression(bound(prop), prop.loc)
    prop.exp.content = `${wrap}((${prop.exp.content}), ${local})`
    // Vue parsed the expression already: drop that tree so the new text is parsed again.
    prop.exp.ast = undefined
  }

  const pieces: string[] = []
  const at = new Map<number, number>()
  children.forEach((child, i) => {
    if (child.type === TEXT) at.set(i, pieces.push(JSON.stringify(child.content)) - 1)
    else if (child.type === INTERPOLATION) at.set(i, pieces.push(`(${(child.content as { content: string }).content})`) - 1)
    else if (child.type !== COMMENT) pieces.push(JSON.stringify(child.tagType === ELEMENT_TAG && !INLINE.has(child.tag!) ? BREAK : OPAQUE))
  })
  const hasText = [...at.keys()].some((i) => children[i]!.type === INTERPOLATION || /\S/.test(String(children[i]!.content)))
  if (!hasText) return
  const list = `[${pieces.join(', ')}]`
  for (const [i, piece] of at) {
    const child = children[i]!
    children[i] = { type: INTERPOLATION, loc: child.loc, content: expression(`$ttr(${list}, ${piece}, ${local})`, child.loc) }
  }
}

/**
 * Vue compiler transform: every text of a template, `v-html` and Portable Text passed as
 * `:value` go through the fixer at render time, on the server and in the browser alike.
 */
export function ttrTransform(node: Node): void {
  // The whole template at once, before Vue's own transforms copy any part of it (SSR slots).
  if (node.type === 0) visit(node, { skip: false, on: false })
}
