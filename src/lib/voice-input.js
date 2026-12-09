import { Capacitor, registerPlugin } from '@capacitor/core'

const VoiceInput = registerPlugin('VoiceInput')

function browserRecognition() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

/** ¿Se puede dictar aquí? En la APK siempre; en la web, según el navegador. */
export function canDictate() {
  return Capacitor.getPlatform() === 'android' || Boolean(browserRecognition())
}

/**
 * Escucha una frase y devuelve el texto. En la APK usa el reconocedor de voz
 * del sistema; en la web, el del navegador. Lanza un Error con un mensaje en
 * español si se cancela o no se entiende nada (`error.code === 'CANCELLED'`
 * cuando el usuario cerró el dictado, para no mostrarlo como fallo).
 */
export async function dictate({ prompt = 'Di tus gastos' } = {}) {
  if (Capacitor.getPlatform() === 'android') {
    try {
      const result = await VoiceInput.listen({ prompt })
      return String(result?.text || '').trim()
    } catch (error) {
      const failure = new Error(error?.message || 'No se pudo dictar.')
      failure.code = error?.code
      throw failure
    }
  }

  const Recognition = browserRecognition()
  if (!Recognition) {
    const failure = new Error(
      'Este navegador no permite dictar. Escribe los gastos en el cuadro.',
    )
    failure.code = 'UNAVAILABLE'
    throw failure
  }
  return new Promise((resolve, reject) => {
    const recognition = new Recognition()
    recognition.lang = 'es-ES'
    recognition.interimResults = false
    recognition.maxAlternatives = 1
    let settled = false
    recognition.onresult = (event) => {
      settled = true
      resolve(String(event.results?.[0]?.[0]?.transcript || '').trim())
    }
    recognition.onerror = (event) => {
      if (settled) return
      settled = true
      const failure = new Error(
        event.error === 'not-allowed'
          ? 'Permite el micrófono en el navegador para dictar.'
          : event.error === 'no-speech'
            ? 'No se oyó nada. Prueba otra vez.'
            : 'No se pudo dictar. Prueba otra vez.',
      )
      failure.code = event.error === 'aborted' ? 'CANCELLED' : event.error
      reject(failure)
    }
    recognition.onend = () => {
      if (settled) return
      settled = true
      const failure = new Error('No se oyó nada. Prueba otra vez.')
      failure.code = 'EMPTY'
      reject(failure)
    }
    recognition.start()
  })
}
