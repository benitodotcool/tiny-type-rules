import { Fragment, jsxDEV as reactJsxDEV } from 'react/jsx-dev-runtime'

import { serverEnv } from './env.server.ts'
import { build } from './shared.ts'

export { Fragment }

export const jsxDEV = (type: unknown, props: Record<string, unknown>, key: unknown, ...rest: unknown[]) =>
  build(reactJsxDEV as never, serverEnv(), type, props, key, rest)
