import { createElementWith } from './create-element.ts'
import { serverEnv } from './env.server.ts'

export { TTRProvider } from './env.server.ts'
export type { TTRProviderProps } from './context.ts'
export type { Settings as TTRSettings } from './shared.ts'

export const createElement = createElementWith(serverEnv)
