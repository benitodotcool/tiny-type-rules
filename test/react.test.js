import assert from 'node:assert/strict'
import { test } from 'node:test'

import { act, useMemo, useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { TTRDeferred } from '../src/react/context.ts'
import { createElement, TTRProvider, useTTR } from '../src/react/index.ts'
import { jsxDEV } from '../src/react/jsx-dev-runtime.ts'
import { Fragment, jsx, jsxs } from '../src/react/jsx-runtime.ts'
import { build } from '../src/react/shared.ts'

const show = (s) => s.replaceAll(' ', '~').replaceAll(' ', '^').replaceAll('&nbsp;', '~')
const render = (page, props = { locale: 'fr' }) => show(renderToStaticMarkup(jsx(TTRProvider, { ...props, children: jsx(page, {}) })))

test('text written in JSX is fixed while rendering', () => {
  const title = 'Il a dit : "Bonjour !"'
  const Page = () =>
    jsxs('main', {
      children: [
        jsx('h1', { children: title }),
        jsxs('p', { children: ['Le ', jsx('em', { children: 'titre' }), ' : vraiment ?'] }),
        jsxs('p', { children: ['Bonjour ', 'Ana', ' !'] }),
        jsx(Fragment, { children: "C'est fini..." }),
      ],
    })
  assert.equal(
    render(Page),
    '<main><h1>Il a dit~: «~Bonjour^!~»</h1><p>Le <em>titre</em>~: vraiment^?</p><p>Bonjour Ana^!</p>C’est fini…</main>',
  )
})

test('nothing is fixed without a language', () => {
  const Page = () => jsx('p', { children: 'Oui !' })
  assert.equal(render(Page, {}), '<p>Oui !</p>')
  assert.equal(show(renderToStaticMarkup(jsx(Page, {}))), '<p>Oui !</p>')
})

test('lang, data-ttr-prevent, data-ttr and code scope their descendants', () => {
  const Page = () =>
    jsxs('div', {
      children: [
        jsx('p', { lang: 'en', children: jsxs('span', { children: ['Yes ', jsx('b', { children: 'sir' }), ' !'] }) }),
        jsx('section', {
          'data-ttr-prevent': true,
          children: jsxs('p', { children: ['Non ! ', jsx('span', { 'data-ttr': '', children: 'Oui !' })] }),
        }),
        jsxs('p', { children: ['Lancez ', jsx('code', { children: 'a : b' }), ' !'] }),
        jsx('p', { 'data-ttr-lang': 'en', children: "It's" }),
      ],
    })
  assert.equal(
    render(Page),
    '<div><p lang="en"><span>Yes <b>sir</b>!</span></p><section data-ttr-prevent="true"><p>Non ! <span data-ttr="">Oui^!</span></p></section><p>Lancez <code>a : b</code>^!</p><p data-ttr-lang="en">It’s</p></div>',
  )
})

test('a scope around several children raises no key warning', () => {
  const { error } = console
  const errors = []
  console.error = (...args) => errors.push(args.join(' '))
  try {
    const Keys = () => jsx('div', { lang: 'en', children: jsxs('p', { children: [jsx('b', { children: 'a !' }), jsx('i', { children: 'b' })] }) })
    assert.equal(render(Keys), '<div lang="en"><p><b>a!</b><i>b</i></p></div>')
    assert.deepEqual(errors, [])
  } finally {
    console.error = error
  }
})

test('HTML and Portable Text props are fixed', () => {
  const body = [{ _type: 'block', children: [{ _type: 'span', text: 'Oui !' }] }]
  const Rich = ({ value }) => jsx('p', { children: value[0].children[0].text })
  const Page = () =>
    jsxs('div', {
      children: [jsx('div', { dangerouslySetInnerHTML: { __html: '<p>Oui : non ?</p>' } }), jsx(Rich, { value: body })],
    })
  assert.equal(render(Page), '<div><div><p>Oui~: non^?</p></div><p>Oui^!</p></div>')
  assert.equal(body[0].children[0].text, 'Oui !')
})

test('component children and render props are fixed where they render', () => {
  const Link = ({ children }) => jsx('a', { href: '/', children })
  const Render = ({ children }) => jsx('p', { children: children('Oui !') })
  const Page = () => jsxs('div', { children: [jsx(Link, { children: 'Accueil !' }), jsx(Render, { children: (s) => s })] })
  assert.equal(render(Page), '<div><a href="/">Accueil^!</a><p>Oui^!</p></div>')
})

test('the dev runtime behaves the same', () => {
  const Page = () => jsxDEV('p', { children: 'Oui !' }, undefined, false, undefined, undefined)
  assert.equal(render(Page), '<p>Oui^!</p>')
})

test('settings and useTTR', () => {
  const Page = () => jsxs('p', { children: [useTTR().text('Titre : oui'), ' / Non !'] })
  assert.equal(render(Page, { locale: 'fr', locales: { fr: { spaceBefore: { '!': '' } } } }), '<p>Titre~: oui / Non!</p>')
})

test('elements created outside a render are left as written, until a provider holds them', () => {
  const outside = jsx('p', { children: 'Oui !' })
  assert.equal(show(renderToStaticMarkup(outside)), '<p>Oui !</p>')
  assert.equal(render(() => outside), '<p>Oui !</p>')
  assert.equal(show(renderToStaticMarkup(jsx(TTRProvider, { locale: 'fr', children: outside }))), '<p>Oui^!</p>')
})

test('a nested provider sets the language of its own children', () => {
  const Page = () => jsxs('div', { children: ['Oui !', jsx(TTRProvider, { locale: 'en', children: jsx('p', { children: '"Hi" !' }) })] })
  assert.equal(render(Page), '<div>Oui^!<p>“Hi”!</p></div>')
})

test('text before a line break, an image or a component', () => {
  const Icon = () => jsx('i', {})
  const Page = () => jsxs('p', { children: ['Oui !', jsx('br', {}), 'Quoi ?', jsx(Icon, {}), ' "a"', jsx('br', {}), '"b"'] })
  assert.equal(render(Page), '<p>Oui^!<br/>Quoi^?<i></i> «~a~»<br/>«~b~»</p>')
})

test('providers with different settings for one language do not share results', () => {
  const Page = () => jsx('p', { children: 'Partagé !' })
  assert.equal(render(Page), '<p>Partagé^!</p>')
  assert.equal(render(Page, { locale: 'fr', locales: { fr: { spaceBefore: { '!': '' } } } }), '<p>Partagé!</p>')
})

test('createElement, which compilers use for a key after a spread', () => {
  const props = { className: 'a' }
  const Page = () => createElement('p', { ...props, key: 'k' }, 'Oui ', createElement('b', null, 'non !'), ' !')
  assert.equal(render(Page), '<p class="a">Oui <b>non^!</b>^!</p>')
  assert.equal(createElement('p', { key: 'k' }).key, 'k')
  assert.equal(render(() => createElement('p', { children: 'Oui !' })), '<p>Oui^!</p>')
})

test('the code in next/script is never touched', () => {
  const Script = ({ children }) => jsx('script', { children })
  Object.defineProperty(Script, '__nextScript', { value: true })
  const code = 'a = b ? 1 : 2'
  assert.equal(render(() => jsx(Script, { children: code })), `<script>${code}</script>`)

  const reference = Object.assign(() => {}, { $$typeof: Symbol.for('react.client.reference'), $$id: '[project]/node_modules/next/dist/client/script.js#' })
  assert.equal(build(jsx, { settings: { locale: 'fr' } }, reference, { children: code }, undefined, []).props.children, code)
})

test('server text created before the provider is fixed by the provider around it', () => {
  const env = { settings: undefined, provider: undefined, deferred: TTRDeferred }
  const make = (type, props) => build(Array.isArray(props.children) ? jsxs : jsx, env, type, props, undefined, [])
  const page = make('main', {
    children: [
      make('h1', { children: 'Titre : "oui" !' }),
      make('p', { children: ['Un ', make('em', { children: 'mot' }), ' !'] }),
      make('div', { dangerouslySetInnerHTML: { __html: '<p>Oui !</p>' } }),
      make('p', { lang: 'en', children: 'Yes !' }),
      make('section', { 'data-ttr-prevent': '', children: make('p', { children: 'Non !' }) }),
      make('pre', { children: 'a : b' }),
    ],
  })
  assert.equal(
    render(() => page),
    '<main><h1>Titre~: «~oui~»^!</h1><p>Un <em>mot</em>^!</p><div><p>Oui^!</p></div><p lang="en">Yes!</p><section data-ttr-prevent=""><p>Non !</p></section><pre>a : b</pre></main>',
  )
})

test('JSX in hook callbacks is fixed, with no warning from React', async () => {
  const { Window } = await import('happy-dom')
  const window = new Window()
  const saved = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: undefined }
  const { error } = console
  const errors = []
  console.error = (...args) => errors.push(args.join(' '))
  const Page = () => {
    const memo = useMemo(() => jsx('i', { children: 'Memo !' }), [])
    const [state] = useState(() => jsx('b', { children: 'State !' }))
    return jsxs('p', { children: [memo, state, ' Oui !'] })
  }
  const expected = '<p><i>Memo^!</i><b>State^!</b> Oui^!</p>'
  try {
    assert.equal(render(Page), expected)
    // `act` finishes all the work of React before it returns: nothing reads `window` once it is gone.
    Object.assign(globalThis, { window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true })
    const { createRoot } = await import('react-dom/client')
    const root = createRoot(window.document.body)
    await act(() => root.render(jsx(TTRProvider, { locale: 'fr', children: jsx(Page, {}) })))
    assert.equal(show(window.document.body.innerHTML), expected)
    // The provider changes: components that read it render again.
    await act(() => root.render(jsx(TTRProvider, { locale: 'en', children: jsx(Page, {}) })))
    assert.match(show(window.document.body.innerHTML), / Oui!<\/p>$/)
    await act(() => root.unmount())
    assert.deepEqual(errors, [])
  } finally {
    console.error = error
    Object.assign(globalThis, saved)
    await window.happyDOM.close()
  }
})
