const CONTINUE_TIMER_MESSAGE = 'timer-check-in-continue'
const PAUSE_TIMER_MESSAGE = 'timer-check-in-pause'
const WINDOW_CLIENT_QUERY = { type: 'window', includeUncontrolled: true }

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('notificationclick', (event) => {
  if (!event.action) {
    event.notification.close()
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll(WINDOW_CLIENT_QUERY)
      if (clients[0]) {
        await clients[0].focus()
      } else {
        await self.clients.openWindow(self.registration.scope)
      }
    })())
    return
  }

  const messageType = event.action === 'continue'
    ? CONTINUE_TIMER_MESSAGE
    : event.action === 'pause'
      ? PAUSE_TIMER_MESSAGE
      : null
  if (!messageType) return

  const timerId = event.notification.data?.timerId
  if (typeof timerId !== 'string' || !timerId) {
    event.notification.close()
    return
  }

  event.waitUntil((async () => {
    const clients = await self.clients.matchAll(WINDOW_CLIENT_QUERY)
    for (const client of clients) {
      client.postMessage({ type: messageType, timerId })
    }
    event.notification.close()
  })())
})
