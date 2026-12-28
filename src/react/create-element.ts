import { createElement as reactCreateElement } from 'react'

import { build, type Env, type Jsx, type Props } from './shared.ts'

const create = ((type: never, { children, ...props }: Props, key: unknown, isStatic: boolean) => {
  const config = (key === undefined ? props : { ...props, key }) as never
  if (children === undefined) return reactCreateElement(type, config)
  return isStatic ? reactCreateElement(type, config, ...(children as [])) : reactCreateElement(type, config, children as never)
}) as Jsx

/**
 * `createElement` with its text fixed. Compilers import it from `jsxImportSource`, in place of
 * `jsx`, for an element with a `key` after a spread: `<li {...props} key={id}>`.
 */
export const createElementWith = (env: () => Env) =>
  ((type: unknown, config: Props | null, ...children: unknown[]) => {
    const { key, ...props } = config ?? {}
    if (children.length) props.children = children.length > 1 ? children : children[0]
    return build(create, env(), type, props, key, [children.length > 1])
  }) as unknown as typeof reactCreateElement
