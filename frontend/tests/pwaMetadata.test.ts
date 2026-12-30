import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const manifest = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8'),
)
const appIcon = readFileSync(resolve(process.cwd(), 'public/favicon_2.svg'), 'utf8')
const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
const main = readFileSync(resolve(process.cwd(), 'src/main.tsx'), 'utf8')
const timerServiceWorker = readFileSync(resolve(process.cwd(), 'public/timer-sw.js'), 'utf8')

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

  it('registers the Timer notification worker and forwards Continue Timer actions', () => {
    expect(main).toContain('navigator.serviceWorker.register')
    expect(main).toContain('timer-sw.js')
    expect(timerServiceWorker).toContain("addEventListener('notificationclick'")
    expect(timerServiceWorker).toContain("CONTINUE_TIMER_MESSAGE = 'timer-check-in-continue'")
    expect(timerServiceWorker).toContain('client.postMessage({ type: CONTINUE_TIMER_MESSAGE, timerId })')
    expect(timerServiceWorker).not.toContain('.focus()')
    expect(timerServiceWorker).not.toContain('clients.openWindow')
    expect(timerServiceWorker).not.toContain('.navigate(')
  })
})
