const CONTINUE_TIMER_MESSAGE = 'timer-check-in-continue'

self.addEventListener('notificationclick', (event) => {
  if (event.action && event.action !== 'continue') return

  event.notification.close()
  const timerId = event.notification.data?.timerId
  if (!timerId) return

  event.waitUntil((async () => {
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of clients) {
      client.postMessage({ type: CONTINUE_TIMER_MESSAGE, timerId })
    }
    if (clients.length > 0) {
      await clients[0].focus()
    }
  })())
})
