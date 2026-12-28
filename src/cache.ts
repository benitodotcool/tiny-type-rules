import type { Typo } from './index.ts'

// Frameworks render the same text again and again: remember the last results.
// Per fixer: two providers or two apps may have different settings for one language.
const results = new WeakMap<Typo, Map<string, string[]>>()

/** `typo.parts`, memoized. */
export function cachedParts(typo: Typo, parts: string[], locale: string): string[] {
  let cache = results.get(typo)
  if (!cache) results.set(typo, (cache = new Map()))
  const key = `${locale}\u0000${parts.join('\u0001')}`
  let fixed = cache.get(key)
  if (!fixed) {
    if (cache.size > 2000) cache.clear()
    cache.set(key, (fixed = typo.parts(parts, locale)))
  }
  return fixed
}

const portableTexts = new WeakMap<Typo, WeakMap<object, Map<string, unknown>>>()

/** Portable Text fixed, memoized per fixer and array; any other value comes back as is. */
export function cachedValue(typo: Typo, value: unknown, locale: string): unknown {
  const isPortableText =
    Array.isArray(value) &&
    value.some((b) => (b as { _type?: unknown } | null)?._type === 'block' && Array.isArray((b as { children?: unknown }).children))
  if (!isPortableText) return value
  let arrays = portableTexts.get(typo)
  if (!arrays) portableTexts.set(typo, (arrays = new WeakMap()))
  let cache = arrays.get(value)
  if (!cache) arrays.set(value, (cache = new Map()))
  if (!cache.has(locale)) cache.set(locale, typo.portableText(value, locale))
  return cache.get(locale)
}
