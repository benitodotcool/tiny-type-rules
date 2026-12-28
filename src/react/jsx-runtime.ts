import { Fragment, jsx as reactJsx, jsxs as reactJsxs } from 'react/jsx-runtime'

import { clientEnv } from './context.ts'
import { build } from './shared.ts'

export { Fragment }
export type { JSX } from 'react/jsx-runtime'

type Props = Record<string, unknown>

export const jsx = (type: unknown, props: Props, key?: unknown) => build(reactJsx as never, clientEnv(), type, props, key, [])
export const jsxs = (type: unknown, props: Props, key?: unknown) => build(reactJsxs as never, clientEnv(), type, props, key, [])
