import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import ReactTestRenderer from 'react-test-renderer'
import { createServer } from 'vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

async function mountLandingPage(signIn) {
  const vite = await createServer({
    configFile: resolve(projectRoot, 'vite.config.js'),
    root: projectRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  })
  try {
    const { default: LandingPage } = await vite.ssrLoadModule(
      '/src/components/auth/LandingPage.jsx',
    )
    const renderer = ReactTestRenderer.create(
      React.createElement(LandingPage, {
        signIn,
        signUp: async () => ({ data: { session: null }, error: null }),
        signInWithGoogle: async () => ({ error: null }),
      }),
    )
    return { renderer, close: () => vite.close() }
  } catch (error) {
    await vite.close()
    throw error
  }
}

test('el formulario de acceso normaliza el correo y llama al servicio con las credenciales introducidas', async () => {
  const calls = []
  const mounted = await mountLandingPage(async (...args) => {
    calls.push(args)
    return { data: { session: { access_token: 'test' } }, error: null }
  })
  try {
    const inputs = mounted.renderer.root.findAllByType('input')
    const email = inputs.find((input) => input.props.type === 'email')
    const password = inputs.find((input) => input.props.type === 'password')
    await ReactTestRenderer.act(async () => {
      email.props.onChange({ target: { value: '  tester@example.invalid  ' } })
      password.props.onChange({ target: { value: 'correct-horse-9' } })
    })
    await ReactTestRenderer.act(async () => {
      await mounted.renderer.root
        .findByType('form')
        .props.onSubmit({ preventDefault() {} })
    })
    assert.deepEqual(calls, [['tester@example.invalid', 'correct-horse-9']])
    assert.equal(
      mounted.renderer.root.findAll((node) => node.props.role === 'alert')
        .length,
      0,
    )
  } finally {
    mounted.renderer.unmount()
    await mounted.close()
  }
})

test('el formulario muestra un error y no envía contraseñas demasiado cortas', async () => {
  let calls = 0
  const mounted = await mountLandingPage(async () => {
    calls += 1
    return { data: {}, error: null }
  })
  try {
    const inputs = mounted.renderer.root.findAllByType('input')
    await ReactTestRenderer.act(async () => {
      inputs
        .find((input) => input.props.type === 'email')
        .props.onChange({ target: { value: 'tester@example.invalid' } })
      inputs
        .find((input) => input.props.type === 'password')
        .props.onChange({ target: { value: 'short' } })
    })
    await ReactTestRenderer.act(async () => {
      await mounted.renderer.root
        .findByType('form')
        .props.onSubmit({ preventDefault() {} })
    })
    assert.equal(calls, 0)
    assert.match(
      mounted.renderer.root
        .find((node) => node.props.role === 'alert')
        .children.join(''),
      /al menos 8 caracteres/,
    )
  } finally {
    mounted.renderer.unmount()
    await mounted.close()
  }
})

test('el error devuelto por el servicio de autenticación se presenta al usuario', async () => {
  const mounted = await mountLandingPage(async () => ({
    data: null,
    error: new Error('Credenciales no válidas.'),
  }))
  try {
    const inputs = mounted.renderer.root.findAllByType('input')
    await ReactTestRenderer.act(async () => {
      inputs
        .find((input) => input.props.type === 'email')
        .props.onChange({ target: { value: 'tester@example.invalid' } })
      inputs
        .find((input) => input.props.type === 'password')
        .props.onChange({ target: { value: 'password-123' } })
    })
    await ReactTestRenderer.act(async () => {
      await mounted.renderer.root
        .findByType('form')
        .props.onSubmit({ preventDefault() {} })
    })
    assert.match(
      mounted.renderer.root
        .find((node) => node.props.role === 'alert')
        .children.join(''),
      /Credenciales no válidas/,
    )
  } finally {
    mounted.renderer.unmount()
    await mounted.close()
  }
})
