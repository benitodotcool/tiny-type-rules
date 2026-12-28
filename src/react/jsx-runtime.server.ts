import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime'

import { serverEnv } from './env.server.ts'
import { build } from './shared.ts'

export { Fragment }

type Props = Record<string, unknown>

export const jsx = (type: unknown, props: Props, key?: unknown) =>
  build(reactJsx as never, serverEnv(), type, props, key, [])
export const jsxs = (type: unknown, props: Props, key?: unknown) =>
  build(reactJsxs as never, serverEnv(), type, props, key, [])
