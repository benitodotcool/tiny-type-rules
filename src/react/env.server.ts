import { cache, createElement } from 'react'

import { TTRClientProvider, TTRDeferred, type TTRProviderProps } from './context.ts'
import { defaults, withDefaults } from './defaults.ts'
import type { Env, Settings } from './shared.ts'

/** Settings of the current request, for Server Components, which cannot read context. */
const requestSettings = cache((): { current?: Settings } => ({}))

/**
 * Sets the language and settings of the request for every text rendered below it,
 * in Server and Client Components. Not needed on a site whose only language is in `next.config` (`withTTR`).
 */
export function TTRProvider({ children, locale, locales, auto }: TTRProviderProps) {
  requestSettings().current = withDefaults({ locale, locales })
  return createElement(TTRClientProvider, { locale, locales, auto }, children)
}

/** What the server runtimes know when they create an element. */
export function serverEnv(): Env {
  const request = requestSettings()
  const settings = request.current ?? defaults
  // The provider has not rendered: its layout is async, or already on screen (client navigation).
  // Outside a render (an image route, an email) `cache` keeps nothing, and there is no one to defer to.
  const deferred = request.current || defaults?.locale || request !== requestSettings() ? undefined : TTRDeferred
  return { settings, provider: TTRProvider, deferred }
}
