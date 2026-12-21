// Pedido de «nuevo gasto / nuevo ingreso» desde el botón Añadir.
//
// La pantalla de destino puede no estar montada todavía cuando se pide (hay
// que cambiar de página y cargarla). El pedido queda guardado hasta que esa
// pantalla lo recoja, ya sea al montarse o al recibir el evento, y solo se
// atiende una vez. Así no depende de cuántos fotogramas tarde en pintarse.

const KEY = '__finanzasPendingCreate'

/** Guarda el pedido y avisa a la pantalla si ya está escuchando. */
export function requestCreate(eventName) {
  window[KEY] = eventName
  window.dispatchEvent(new Event(eventName))
}

/** Devuelve true una sola vez por pedido del tipo indicado. */
export function consumeCreate(eventName) {
  if (window[KEY] !== eventName) return false
  delete window[KEY]
  return true
}
