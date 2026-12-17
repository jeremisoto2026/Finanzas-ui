import test from 'node:test'
import assert from 'node:assert/strict'
import { createPageHistory } from '../src/lib/back-navigation.js'

test('atrás vuelve a la pantalla anterior y termina en Inicio', () => {
  const history = createPageHistory()
  history.visit('Dashboard', 'Gastos')
  history.visit('Gastos', 'Cuentas')
  history.visit('Cuentas', 'Reservas')
  assert.equal(history.back('Reservas'), 'Cuentas')
  assert.equal(history.back('Cuentas'), 'Gastos')
  assert.equal(history.back('Gastos'), 'Dashboard')
  // En Inicio la app ya no usa «atrás»: decide Android (pulsar dos veces).
  assert.equal(history.back('Dashboard'), null)
})

test('ir a Inicio vacía el historial y no se repiten pantallas', () => {
  const history = createPageHistory()
  history.visit('Dashboard', 'Gastos')
  history.visit('Gastos', 'Cuentas')
  history.visit('Cuentas', 'Gastos')
  assert.equal(history.back('Gastos'), 'Cuentas')
  assert.equal(history.back('Cuentas'), 'Dashboard')
  history.visit('Dashboard', 'Calendario')
  history.visit('Calendario', 'Dashboard')
  assert.equal(history.back('Calendario'), 'Dashboard')
})
