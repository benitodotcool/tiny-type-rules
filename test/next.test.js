import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import { jsx as reactJsx } from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'

import { withTTR } from '../src/next/index.ts'

// What Next.js does with `env`, before the library loads.
const settings = { locale: 'fr', locales: { fr: { spaceBefore: { ':': '' } } } }
process.env.TTR_SETTINGS = withTTR({}, settings).env.TTR_SETTINGS

const { TTRClientProvider, TTRDeferred } = await import('../src/react/context.ts')
const { serverEnv } = await import('../src/react/env.server.ts')
const { name } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const { TTRProvider, useTTR } = await import('../src/react/index.ts')
const { jsx, jsxs } = await import('../src/react/jsx-runtime.ts')
const { build } = await import('../src/react/shared.ts')

const show = (s) => s.replaceAll('\u00a0', '~').replaceAll('\u202f', '^').replaceAll('&nbsp;', '~')
const render = (element) => show(renderToStaticMarkup(element))

test('withTTR keeps the rest of the config', async () => {
  const config = { reactStrictMode: true, env: { A: '1' }, transpilePackages: ['x'] }
  const expected = {
    reactStrictMode: true,
    env: { A: '1', TTR_SETTINGS: '{"locale":"fr"}' },
    transpilePackages: ['x', name],
  }
  assert.deepEqual(withTTR(config, { locale: 'fr' }), expected)
  assert.deepEqual(config, { reactStrictMode: true, env: { A: '1' }, transpilePackages: ['x'] })
  assert.deepEqual(await withTTR(async (phase) => ({ ...config, env: { A: phase } }), { locale: 'fr' })('1'), expected)
})

test('without a provider, the settings of next.config apply', () => {
  const Page = () => jsxs('p', { title: useTTR().text('Titre !'), children: ['Oui !', ' Note : ', jsx('b', { lang: 'en', children: 'Yes !' })] })
  assert.equal(render(jsx(Page, {})), '<p title="Titre^!">Oui^! Note: <b lang="en">Yes!</b></p>')
})

test('a provider wins, and takes what it leaves out from next.config', () => {
  const Page = () => jsx('p', { children: 'Note : "oui" !' })
  const inside = (props) => render(jsx(TTRProvider, { ...props, children: jsx(Page, {}) }))
  assert.equal(inside({}), '<p>Note: «~oui~»^!</p>')
  assert.equal(inside({ locale: 'en' }), '<p>Note: “oui”!</p>')
  assert.equal(inside({ locales: {} }), '<p>Note~: «~oui~»^!</p>')
  assert.equal(render(jsx(TTRProvider, { children: jsx('p', { children: 'Oui !' }) })), '<p>Oui^!</p>')
})

test('the server fixes props without a provider, as after a click on a link', () => {
  const env = serverEnv()
  assert.equal(env.deferred, undefined)
  const Link = Object.assign(() => {}, { $$typeof: Symbol.for('react.client.reference'), $$id: 'link.js#' })
  assert.equal(show(build(reactJsx, env, Link, { children: 'Accueil !' }, undefined, []).props.children), 'Accueil^!')
  const value = [{ _type: 'block', children: [{ _type: 'span', text: 'Oui !' }] }]
  assert.equal(show(build(reactJsx, env, () => {}, { value }, undefined, []).props.value[0].children[0].text), 'Oui^!')
})

test('settings known without a language still leave the text to the provider around it', () => {
  const env = { settings: { locales: settings.locales }, provider: undefined, deferred: TTRDeferred }
  const make = (children, props) => build(reactJsx, env, 'p', { ...props, children }, undefined, [])
  assert.equal(make('Oui !').type, TTRDeferred)
  assert.equal(render(jsx(TTRClientProvider, { locale: 'en', children: make('Yes !') })), '<p>Yes!</p>')
  assert.equal(render(make('Note : oui !', { lang: 'fr' })), '<p lang="fr">Note: oui^!</p>')
})
