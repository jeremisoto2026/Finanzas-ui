import { Capacitor, registerPlugin } from '@capacitor/core'

const AccountExport = registerPlugin('AccountExport')

function toBase64(bytes) {
  let binary = ''
  const chunkSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))
  }
  return btoa(binary)
}

export async function downloadAccountExport(data, fileName, mimeType) {
  const blob = new Blob([data], { type: mimeType })
  if (Capacitor.isNativePlatform()) {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    const result = await AccountExport.save({
      fileName,
      mimeType: mimeType.split(';')[0],
      base64: toBase64(bytes),
    })
    if (!result?.success || !result?.uri) {
      throw new Error('Android no confirmó que el archivo se guardara.')
    }
    return {
      fileName: result.fileName || fileName,
      native: true,
      notificationShown: result.notificationShown === true,
    }
  }

  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = fileName
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    return { fileName, native: false }
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}
