import { clientEnv } from './context.ts'
import { createElementWith } from './create-element.ts'

export { TTRClientProvider as TTRProvider, useTTR, type TTRProviderProps } from './context.ts'
export type { Settings as TTRSettings } from './shared.ts'

export const createElement = createElementWith(clientEnv)
