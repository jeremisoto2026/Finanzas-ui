import test from 'node:test'
import assert from 'node:assert/strict'
import {
  classifyLiteralBankMovementDirection,
  normalizeAiLabDirection,
} from '../supabase/functions/_shared/finance-ai-lab-direction.js'

test('bank notices are classified only by literal incoming or outgoing direction', () => {
  assert.equal(
    classifyLiteralBankMovementDirection('Revolut: Has recibido 150,00 EUR mediante transferencia desde tu cuenta BBVA.'),
    'income',
  )
  assert.equal(
    classifyLiteralBankMovementDirection('BBVA: Has enviado una transferencia de 200,00 EUR a tu cuenta Revolut.'),
    'expense',
  )
  assert.equal(
    classifyLiteralBankMovementDirection('Has recibido 150 EUR y has enviado 200 EUR.'),
    null,
  )
  assert.equal(classifyLiteralBankMovementDirection('Saldo disponible: 500,00 EUR.'), null)
})

test('AI Lab never exposes an internal-transfer direction', () => {
  assert.equal(normalizeAiLabDirection('income'), 'income')
  assert.equal(normalizeAiLabDirection('expense'), 'expense')
  assert.equal(normalizeAiLabDirection('unknown'), 'unknown')
  assert.equal(normalizeAiLabDirection('transfer'), 'unknown')
  assert.equal(normalizeAiLabDirection(null), 'unknown')
})
