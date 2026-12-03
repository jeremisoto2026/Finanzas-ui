self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data?.text() || 'Tienes un recordatorio pendiente.' }
  }

  event.waitUntil(self.registration.showNotification(payload.title || 'Recordatorio de Finanzas', {
    body: payload.body || 'Tienes un pago próximo a vencer.',
    icon: '/pwa-icon-192.png',
    badge: '/finanzas-badge-96.png',
    tag: payload.tag || 'finanzas-recordatorio',
    renotify: false,
    data: { url: payload.url || '/', notificationId: payload.notificationId || null },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  // Push payloads are untrusted: never navigate a notification click off-origin.
  let targetUrl = new URL('/', self.location.origin)
  try {
    const requestedUrl = new URL(event.notification.data?.url || '/', self.location.origin)
    if (requestedUrl.origin === self.location.origin) targetUrl = requestedUrl
  } catch {
    // Invalid URLs fall back to the app root.
  }
  targetUrl = targetUrl.href

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus()
        if ('navigate' in client && client.url !== targetUrl) await client.navigate(targetUrl)
        return
      }
    }
    await self.clients.openWindow(targetUrl)
  })())
})
