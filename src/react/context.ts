'use client'

import * as React from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'
import { createContext, createElement, useContext, useEffect, useMemo, type ReactNode } from 'react'

import type { Typo } from '../index.ts'
import type { DomNode } from '../tree.ts'
import { defaults, withDefaults } from './defaults.ts'
import { build, fixerFor, type Env, type Jsx, type Props, type Settings } from './shared.ts'

/** Settings of the nearest provider, read by the JSX runtime of Client Components. */
export const TTRContext = createContext<Settings | null>(null)

export type TTRProviderProps = Settings & {
  children?: ReactNode
  /** Also fixes the whole page in the browser after hydration, and keeps it fixed. */
  auto?: boolean
}

/** Client side of `TTRProvider`. */
export function TTRClientProvider({ children, locale, locales, auto = false }: TTRProviderProps) {
  const key = JSON.stringify(locales ?? null)
  const settings = useMemo<Settings>(() => withDefaults({ locale, locales }), [locale, key])
  useEffect(() => {
    if (!auto) return
    const body = (globalThis as { document?: { body: DomNode } }).document?.body
    return fixerFor(settings).watch(body)
  }, [auto, settings])
  return createElement(TTRContext.Provider, { value: settings }, children)
}

/** The fixer of the nearest `TTRProvider`, for text the JSX runtime does not see (attributes, metadata). */
export const useTTR = (): Typo => fixerFor(useContext(TTRContext) ?? defaults)

/** The part of React's current hook dispatcher used here: `use` in React 19, `readContext` in both. */
type Read = (context: typeof TTRContext) => Settings | null
type Dispatcher = { use?: Read; readContext?: Read } | null | undefined
type Internals = { H?: Dispatcher; ReactCurrentDispatcher?: { current: Dispatcher } } | undefined
const react = React as unknown as Record<string, Internals>
const internals =
  react.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE ?? react.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED

const warns = new WeakMap<Read, boolean>()

/**
 * In development, reading a context logs an error inside `useMemo`, `useState` and `useReducer`
 * callbacks, where JSX is common. React's readers that do so are told apart by the check they make.
 */
function warnsWhenRead(read: Read): boolean {
  let found = warns.get(read)
  if (found === undefined) {
    found = /warnInvalid|isInHookUserCode/.test(Function.prototype.toString.call(read))
    warns.set(read, found)
  }
  return found
}

/** Settings of the nearest provider while a component renders; none outside a render. */
function providerSettings(): Settings | undefined {
  const dispatcher = internals?.H ?? internals?.ReactCurrentDispatcher?.current
  const read = dispatcher?.use ?? dispatcher?.readContext
  if (!read) return undefined
  if (warnsWhenRead(dispatcher?.readContext ?? read)) {
    // The value React holds for the render in progress; the second one is for `renderToString`.
    const held = TTRContext as unknown as Record<'_currentValue' | '_currentValue2', Settings | null | undefined>
    return held._currentValue ?? held._currentValue2 ?? undefined
  }
  try {
    return read(TTRContext) ?? undefined
  } catch {
    return undefined
  }
}

export const clientEnv = (): Env => ({ settings: providerSettings() ?? defaults, provider: TTRClientProvider })

/** Creates an element the server could not fix, for lack of settings, with those of the provider around it. */
export function TTRDeferred({ type, props }: { type: unknown; props: Props }) {
  return build((Array.isArray(props.children) ? jsxs : jsx) as Jsx, clientEnv(), type, props, undefined, []) as ReactNode
}
