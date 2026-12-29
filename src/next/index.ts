import type { TypoOptions } from '../index.ts'

export type TTRSettings = Pick<TypoOptions, 'locale' | 'locales'>

type Config = { env?: Record<string, string | undefined>; transpilePackages?: string[] }

/**
 * Wraps `next.config` to set the language and settings of the whole site:
 * `export default withTTR(nextConfig, { locale: 'fr' })`. A `TTRProvider` still wins over them.
 * On a site in several languages, leave `locale` out and give it to `TTRProvider`.
 */
export function withTTR<T extends object>(nextConfig: T, { locale, locales }: TTRSettings): T {
  if (typeof nextConfig === 'function') {
    const resolve = nextConfig as unknown as (...args: unknown[]) => object | Promise<object>
    return (async (...args: unknown[]) => withTTR(await resolve(...args), { locale, locales })) as unknown as T
  }
  const { env, transpilePackages = [] } = nextConfig as Config
  return {
    ...nextConfig,
    env: { ...env, TTR_SETTINGS: JSON.stringify({ locale, locales }) },
    // The Pages Router leaves packages out of its server bundle, where `env` would not reach this one.
    transpilePackages: [...transpilePackages, '@brun-network/tiny-type-rules'],
  }
}
