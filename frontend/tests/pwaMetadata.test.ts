import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const manifest = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8'),
)
const appIcon = readFileSync(resolve(process.cwd(), 'public/favicon_2.svg'), 'utf8')
const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
const main = readFileSync(resolve(process.cwd(), 'src/main.tsx'), 'utf8')
const timerServiceWorker = readFileSync(resolve(process.cwd(), 'public/timer-sw.js'), 'utf8')

interface TestNotificationClickEvent {
  action: string
  notification: {
    data?: { timerId?: unknown }
    close: () => void
  }
  waitUntil: (promise: Promise<void>) => void
}

interface TestWindowClient {
  postMessage: ReturnType<typeof vi.fn>
  focus?: ReturnType<typeof vi.fn>
  navigate?: ReturnType<typeof vi.fn>
}

function loadTimerServiceWorker(clients: TestWindowClient[]) {
  const listeners = new Map<string, (event: TestNotificationClickEvent) => void>()
  const matchAll = vi.fn(async () => clients)
  const openWindow = vi.fn(async () => undefined)
  const self = {
    addEventListener: vi.fn((type: string, listener: (event: TestNotificationClickEvent) => void) => {
      listeners.set(type, listener)
    }),
    clients: { matchAll, openWindow },
    registration: { scope: 'https://example.test/Project_Tracker/' },
  }
  runInNewContext(timerServiceWorker, { self })
  const notificationClick = listeners.get('notificationclick')
  if (!notificationClick) throw new Error('Timer service worker did not register notificationclick')
  return { matchAll, openWindow, notificationClick }
}

describe('PWA launch metadata', () => {
  it('prefers focusing an existing client while retaining a normal app entry point', () => {
    expect(manifest).toMatchObject({
      start_url: './',
      scope: './',
      display: 'standalone',
      launch_handler: { client_mode: 'focus-existing' },
    })
    expect(html).toMatch(/<link\s+rel="manifest"\s+href="%BASE_URL%manifest\.webmanifest"\s*\/?>/)
    expect(html).toMatch(/<link\s+rel="icon"\s+type="image\/svg\+xml"\s+href="%BASE_URL%favicon_2\.svg\?v=2"\s*\/?>/)
  })

  it('provides a named launcher shortcut and a valid recognizable app icon', () => {
    expect(manifest.shortcuts).toContainEqual(expect.objectContaining({
      name: 'Open Project Tracker',
      url: './',
      icons: [expect.objectContaining({
        src: './favicon_2.svg',
        type: 'image/svg+xml',
      })],
    }))
    expect(manifest.icons).toContainEqual(expect.objectContaining({
      src: './favicon_2.svg',
      sizes: 'any',
      type: 'image/svg+xml',
    }))
    expect(appIcon).toMatch(/<svg\b[^>]*viewBox="0 0 512 512"/)
    expect(appIcon).toContain('<rect')
  })

  it('registers the Timer notification worker', () => {
    expect(main).toContain('navigator.serviceWorker.register')
    expect(main).toContain('timer-sw.js')
    expect(timerServiceWorker).toContain("addEventListener('notificationclick'")
  })

  it('closes only the clicked notification and broadcasts its exact Timer identity', async () => {
    const clientA = { postMessage: vi.fn(), focus: vi.fn(), navigate: vi.fn() }
    const clientB = { postMessage: vi.fn(), focus: vi.fn(), navigate: vi.fn() }
    const { matchAll, openWindow, notificationClick } = loadTimerServiceWorker([clientA, clientB])
    const closeA = vi.fn()
    const closeB = vi.fn()
    let completion: Promise<void> | undefined
    const waitUntil = vi.fn((promise: Promise<void>) => {
      completion = promise
    })

    notificationClick({
      action: 'continue',
      notification: { data: { timerId: 'timer-b' }, close: closeB },
      waitUntil,
    })

    expect(closeB).not.toHaveBeenCalled()
    expect(closeA).not.toHaveBeenCalled()
    expect(waitUntil).toHaveBeenCalledTimes(1)
    await completion
    expect(closeB).toHaveBeenCalledTimes(1)
    expect(matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true })
    expect(clientA.postMessage).toHaveBeenCalledWith({
      type: 'timer-check-in-continue',
      timerId: 'timer-b',
    })
    expect(clientB.postMessage).toHaveBeenCalledWith({
      type: 'timer-check-in-continue',
      timerId: 'timer-b',
    })
    expect(clientA.focus).not.toHaveBeenCalled()
    expect(clientA.navigate).not.toHaveBeenCalled()
    expect(clientB.focus).not.toHaveBeenCalled()
    expect(clientB.navigate).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('broadcasts explicit Pause without focusing, opening, or navigating Tracker', async () => {
    const client = {
      postMessage: vi.fn(),
      focus: vi.fn(async () => undefined),
      navigate: vi.fn(async () => undefined),
    }
    const { openWindow, notificationClick } = loadTimerServiceWorker([client])
    const close = vi.fn()
    let completion: Promise<void> | undefined

    notificationClick({
      action: 'pause',
      notification: { data: { timerId: 'timer-a' }, close },
      waitUntil: (promise) => { completion = promise },
    })

    expect(close).not.toHaveBeenCalled()
    await completion
    expect(close).toHaveBeenCalledTimes(1)
    expect(client.postMessage).toHaveBeenCalledWith({
      type: 'timer-check-in-pause',
      timerId: 'timer-a',
    })
    expect(client.focus).not.toHaveBeenCalled()
    expect(client.navigate).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('focuses Tracker for a notification-body click without continuing a Timer', async () => {
    const client = {
      postMessage: vi.fn(),
      focus: vi.fn(async () => undefined),
      navigate: vi.fn(async () => undefined),
    }
    const { openWindow, notificationClick } = loadTimerServiceWorker([client])
    const close = vi.fn()
    let completion: Promise<void> | undefined

    notificationClick({
      action: '',
      notification: { data: { timerId: 'timer-a' }, close },
      waitUntil: (promise) => { completion = promise },
    })

    expect(close).toHaveBeenCalledTimes(1)
    await completion
    expect(client.focus).toHaveBeenCalledTimes(1)
    expect(client.navigate).not.toHaveBeenCalled()
    expect(client.postMessage).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('opens Tracker for a notification-body click when no app window is alive', async () => {
    const { openWindow, notificationClick } = loadTimerServiceWorker([])
    const close = vi.fn()
    let completion: Promise<void> | undefined

    notificationClick({
      action: '',
      notification: { data: { timerId: 'timer-a' }, close },
      waitUntil: (promise) => { completion = promise },
    })

    expect(close).toHaveBeenCalledTimes(1)
    await completion
    expect(openWindow).toHaveBeenCalledWith('https://example.test/Project_Tracker/')
  })

  it.each(['continue', 'pause'])('does not open Tracker for a %s action with no live app window', async (action) => {
    const { matchAll, openWindow, notificationClick } = loadTimerServiceWorker([])
    const close = vi.fn()
    let completion: Promise<void> | undefined

    notificationClick({
      action,
      notification: { data: { timerId: 'timer-a' }, close },
      waitUntil: (promise) => { completion = promise },
    })

    expect(close).not.toHaveBeenCalled()
    await completion
    expect(close).toHaveBeenCalledTimes(1)
    expect(matchAll).toHaveBeenCalledTimes(1)
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('does not broadcast malformed Timer identities or unsupported actions', () => {
    const client = { postMessage: vi.fn() }
    const { matchAll, notificationClick } = loadTimerServiceWorker([client])
    const close = vi.fn()
    const waitUntil = vi.fn()

    notificationClick({
      action: 'continue',
      notification: { data: { timerId: 42 }, close },
      waitUntil,
    })

    expect(close).toHaveBeenCalledTimes(1)
    expect(waitUntil).not.toHaveBeenCalled()
    expect(matchAll).not.toHaveBeenCalled()
    expect(client.postMessage).not.toHaveBeenCalled()

    notificationClick({
      action: 'dismiss',
      notification: { data: { timerId: 'timer-a' }, close },
      waitUntil,
    })

    expect(close).toHaveBeenCalledTimes(1)
    expect(waitUntil).not.toHaveBeenCalled()
    expect(matchAll).not.toHaveBeenCalled()
    expect(client.postMessage).not.toHaveBeenCalled()
  })
})
