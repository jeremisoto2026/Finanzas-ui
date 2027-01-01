// Datos que una pantalla deja preparados para otra (por ejemplo, el importe
// de «¿Me lo puedo permitir?» para rellenar un gasto nuevo). Solo se leen una
// vez y no salen del navegador.
const KEY = '__finanzasPageDrafts'

function store() {
  if (!window[KEY]) window[KEY] = {}
  return window[KEY]
}

export function setPageDraft(name, value) {
  store()[name] = value
}

export function takePageDraft(name) {
  const drafts = store()
  const value = drafts[name]
  delete drafts[name]
  return value ?? null
}
