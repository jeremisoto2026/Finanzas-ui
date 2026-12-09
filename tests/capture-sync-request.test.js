import test from 'node:test'
import assert from 'node:assert/strict'
import { syncRequestBodyFromNative } from '../src/lib/capture-sync-request.js'

// Same shape as NotificationSyncPayload.kt builds for the background worker.
const workerPayload = {
  redactTransferNames: true,
  captures: [
    {
      id: 'c1',
      merchant: 'Mercadona',
      merchantKey: 'MERCADONA',
      amountCents: 1250,
      currencyCode: 'EUR',
      occurredAtMillis: 1765000000000,
      accountName: null,
      categorySuggestion: null,
      sources: [
        {
          sourceApp: 'bbva',
          packageName: 'com.bbva.bbvacontigo',
          label: 'BBVA',
          isBank: true,
        },
      ],
      isPaired: false,
      notificationText: 'Compra de 12,50 EUR en MERCADONA',
    },
  ],
  incomeCandidates: [
    {
      id: 'i1',
      sourceApp: 'bbva',
      packageName: 'com.bbva.bbvacontigo',
      sourceLabel: 'BBVA',
      amountCents: 2000,
      currencyCode: 'EUR',
      occurredAtMillis: 1765000000000,
      reason: 'Bizum recibido',
      notificationText: '[PERSONA] te ha enviado 20,00 EUR',
    },
  ],
}

test('la sincronización de la interfaz envía exactamente el payload del worker', () => {
  const body = syncRequestBodyFromNative({
    hasPending: true,
    payload: structuredClone(workerPayload),
  })
  assert.deepEqual(body, workerPayload)
})

test('sin capturas pendientes no se llama al servidor', () => {
  assert.equal(
    syncRequestBodyFromNative({ hasPending: false, payload: {} }),
    null,
  )
  assert.equal(
    syncRequestBodyFromNative({
      hasPending: true,
      payload: { captures: [], incomeCandidates: [] },
    }),
    null,
  )
  assert.equal(syncRequestBodyFromNative(null), null)
})
