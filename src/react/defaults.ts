import type { Settings } from './shared.ts'

declare const process: { env: { TTR_SETTINGS?: string } }

/** Settings from `next.config`, which `withTTR` writes into the server and browser bundles. */
function read(): Settings | undefined {
  try {
    // Next.js replaces this exact expression while it builds. Elsewhere, `process` may not exist.
    return JSON.parse(process.env.TTR_SETTINGS!)
  } catch {
    return undefined
  }
}

/** The settings that apply where no `TTRProvider` does. */
export const defaults = read()

/** The settings of a provider: what it leaves out comes from `next.config`. */
export const withDefaults = ({ locale, locales }: Settings): Settings => ({
  locale: locale ?? defaults?.locale,
  locales: locales ?? defaults?.locales,
})
