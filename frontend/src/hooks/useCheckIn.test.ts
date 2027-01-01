import { createElement } from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import timerServiceWorker from '../../public/timer-sw.js?raw'
import type { Timer } from '../types'
import { CheckInModal } from '../components/CheckInModal'
import { RunningTimerSummary } from '../components/RunningTimerSummary'

const api = vi.hoisted(() => ({
  fetchTimers: vi.fn(),
  createTimer: vi.fn(),
  updateTimer: vi.fn(),
  deleteTimer: vi.fn(),
  startTimer: vi.fn(),
  stopTimer: vi.fn(),
  resetTimer: vi.fn(),
  fetchProjectTotalTime: vi.fn(),
}))

vi.mock('../api', () => api)

import { useCheckIn } from './useCheckIn'
import { useTimerStore } from '../store/useTimerStore'

function CheckInModalHarness() {
  const checkIn = useCheckIn()
  return createElement(CheckInModal, {
    isOpen: checkIn.isCheckInPending,
    timer: checkIn.pendingCheckIn?.timer ?? null,
    formattedAwayTime: checkIn.formattedAwayTime,
    onResume: checkIn.resumeTimer,
    onSkip: checkIn.skipCheckIn,
  })
}

const timer: Timer = {
  id: 'timer-a',
  stepId: 'step-a',
  projectId: 'project-a',
  description: 'Test Timer',
  elapsedSeconds: 30,
  isRunning: true,
  startedAt: '2025-01-01T00:00:00.000Z',
  checkInDisabled: true,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
}

function makeTimerPair(a: Partial<Timer> = {}, b: Partial<Timer> = {}) {
  const timerA = { ...timer, checkInDisabled: false, ...a }
  const timerB = {
    ...timer,
    id: 'timer-b',
    stepId: 'step-b',
    projectId: 'project-b',
    checkInDisabled: false,
    ...b,
  }
  return { timerA, timerB }
}

function mockStopTimerResponses(timers: Timer[], elapsedSeconds?: number | Record<string, number>) {
  const timersById = new Map(timers.map((source) => [source.id, source]))
  api.stopTimer.mockImplementation(async (id: string) => {
    const source = timersById.get(id)
    if (!source) throw new Error(`Unexpected Timer stop: ${id}`)
    const elapsed = typeof elapsedSeconds === 'number'
      ? elapsedSeconds
      : elapsedSeconds?.[id]
    return {
      timer: {
        ...source,
        ...(elapsed === undefined ? {} : { elapsedSeconds: elapsed }),
        isRunning: false,
        startedAt: null,
      },
    }
  })
}

const notifications: FakeNotification[] = []

class FakeNotification {
  static permission: NotificationPermission = 'granted'
  static requestPermission = vi.fn(async () => 'granted' as NotificationPermission)
  onclick: ((event: MouseEvent) => void) | null = null
  readonly close = vi.fn()
  readonly title: string
  readonly options?: NotificationOptions

  constructor(title: string, options?: NotificationOptions) {
    const actions = (options as NotificationOptions & { actions?: unknown[] } | undefined)?.actions
    if (actions?.length) {
      throw new TypeError('Notification actions require a service worker registration')
    }
    this.title = title
    this.options = options
    notifications.push(this)
  }
}

describe('Check-in behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-01-01T00:00:00.000Z'))
    localStorage.clear()
    notifications.length = 0
    FakeNotification.permission = 'granted'
    useTimerStore.setState({
      timers: new Map([['step-a', [{ ...timer }]]]),
      runningTimers: new Map(),
      runningTimerId: timer.id,
      projectTotals: new Map(),
      isLoading: false,
      error: null,
    })
    api.fetchTimers.mockResolvedValue({ timers: [timer] })
    api.fetchProjectTotalTime.mockResolvedValue({ totalSeconds: 0 })
    api.updateTimer.mockResolvedValue({})
    api.stopTimer.mockResolvedValue({
      timer: { ...timer, isRunning: false, startedAt: null, elapsedSeconds: 1830 },
    })
    api.startTimer.mockResolvedValue({
      timers: [{ ...timer, elapsedSeconds: 1830, startedAt: new Date().toISOString() }],
    })
    vi.stubGlobal('Notification', FakeNotification)
    const settings = renderHook(() => useCheckIn({ manageTimers: false }))
    act(() => settings.result.current.savePreferences({
      enabled: true,
      intervalMinutes: 30,
      includeAwayTime: false,
    }))
    settings.unmount()
  })

  afterEach(() => {
    cleanup()
    Reflect.deleteProperty(window.navigator, 'serviceWorker')
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('does not prompt or pause a Timer with Check-in disabled', async () => {
    renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(32 * 60 * 1000)
    })

    expect(notifications).toHaveLength(0)
    expect(api.stopTimer).not.toHaveBeenCalled()
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(true)
  })

  it('persists Check-in preferences through the hook', () => {
    const { result } = renderHook(() => useCheckIn({ manageTimers: false }))
    const preferences = {
      enabled: false,
      intervalMinutes: 45,
      includeAwayTime: true,
    }

    act(() => result.current.savePreferences(preferences))

    expect(localStorage.getItem('timer-check-in-preferences')).toBe(JSON.stringify(preferences))
  })

  it('cancels a pending Check-in when disabled and starts a fresh interval when re-enabled', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })
    expect(notifications).toHaveLength(1)

    act(() => {
      useTimerStore.getState().updateTimerById('timer-a', 'step-a', { checkInDisabled: true })
    })
    expect(notifications[0].close).toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })
    expect(api.stopTimer).not.toHaveBeenCalled()

    act(() => {
      useTimerStore.getState().updateTimerById('timer-a', 'step-a', { checkInDisabled: false })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 - 1)
    })
    expect(notifications).toHaveLength(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(notifications).toHaveLength(2)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })
    expect(api.stopTimer).toHaveBeenCalledWith('timer-a')
  })

  it('focuses Tracker from a fallback notification-body click without continuing the Timer', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const { result } = renderHook(() => useCheckIn())
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const initialHref = window.location.href

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })
    expect(notifications).toHaveLength(1)
    expect(notifications[0].title).toBe('Continue Timer')
    expect(notifications[0].options?.body).toContain('Continue Timer')
    expect(notifications[0].options).not.toHaveProperty('actions')

    await act(async () => {
      notifications[0].onclick?.(new MouseEvent('click'))
      await Promise.resolve()
    })
    expect(notifications[0].close).toHaveBeenCalled()
    expect(result.current.isCheckInPending).toBe(false)
    expect(focus).toHaveBeenCalledTimes(1)
    expect(open).not.toHaveBeenCalled()
    expect(window.location.href).toBe(initialHref)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })
    expect(api.stopTimer).toHaveBeenCalledTimes(1)
    expect(api.stopTimer).toHaveBeenCalledWith(enabledTimer.id)
    expect(api.startTimer).not.toHaveBeenCalled()
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(false)
    expect(result.current.pendingCheckIn?.timer.id).toBe(enabledTimer.id)
  })

  it('labels simultaneous fallback notifications with their exact Timer identities', async () => {
    const { timerA, timerB } = makeTimerPair(
      { projectTitle: 'Project Alpha', stepContent: 'Step Alpha' },
      { projectTitle: 'Project Beta', stepContent: 'Step Beta' }
    )
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [timerA]],
        ['step-b', [timerB]],
      ]),
      runningTimers: new Map([
        [timerA.id, timerA],
        [timerB.id, timerB],
      ]),
      runningTimerId: timerA.id,
    })
    renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })

    expect(notifications).toHaveLength(2)
    const [notificationA, notificationB] = notifications
    expect(notificationA.options).toMatchObject({
      tag: 'timer-check-in:timer-a',
      data: { timerId: timerA.id },
    })
    expect(notificationA.options?.body).toContain('Project Alpha')
    expect(notificationA.options?.body).toContain('Step Alpha')
    expect(notificationB.options).toMatchObject({
      tag: 'timer-check-in:timer-b',
      data: { timerId: timerB.id },
    })
    expect(notificationB.options?.body).toContain('Project Beta')
    expect(notificationB.options?.body).toContain('Step Beta')
  })

  it('does not resume a Check-in-paused Timer from a fallback notification-body click', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const settings = renderHook(() => useCheckIn({ manageTimers: false }))
    act(() => settings.result.current.savePreferences({ includeAwayTime: true }))
    settings.unmount()

    const { result } = renderHook(() => useCheckIn())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000 + 5000)
    })
    expect(result.current.isCheckInPending).toBe(true)
    expect(useTimerStore.getState().runningTimerId).toBeNull()

    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const initialHref = window.location.href
    await act(async () => {
      notifications[0].onclick?.(new MouseEvent('click'))
      await Promise.resolve()
    })

    expect(notifications[0].close).toHaveBeenCalled()
    expect(focus).toHaveBeenCalledTimes(1)
    expect(open).not.toHaveBeenCalled()
    expect(window.location.href).toBe(initialHref)
    expect(api.updateTimer).not.toHaveBeenCalled()
    expect(api.startTimer).not.toHaveBeenCalled()
    expect(result.current.pendingCheckIn?.timer.id).toBe(enabledTimer.id)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      elapsedSeconds: 1830,
      isRunning: false,
    })
  })

  it('keeps the in-app Check-in available when notification permission is denied', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    FakeNotification.permission = 'denied'
    const { result } = renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000)
    })

    expect(notifications).toHaveLength(0)
    expect(result.current.isCheckInPending).toBe(true)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      isRunning: false,
      startedAt: null,
    })
  })

  it('keeps the in-app Check-in available when browser notifications are unavailable', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    Reflect.deleteProperty(window, 'Notification')
    const { result } = renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000)
    })

    expect(notifications).toHaveLength(0)
    expect(result.current.isCheckInPending).toBe(true)
  })

  it('does not continue a different Timer from a stale notification', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    renderHook(() => useCheckIn())
    vi.spyOn(window, 'focus').mockImplementation(() => {})

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })
    const staleNotification = notifications[0]
    const otherTimer = {
      ...enabledTimer,
      id: 'timer-b',
      stepId: 'step-b',
    }

    act(() => {
      useTimerStore.setState({
        timers: new Map([['step-b', [otherTimer]]]),
        runningTimerId: otherTimer.id,
      })
    })
    await act(async () => {
      staleNotification.onclick?.(new MouseEvent('click'))
      await Promise.resolve()
    })

    expect(api.startTimer).not.toHaveBeenCalled()
    expect(useTimerStore.getState().runningTimerId).toBe('timer-b')
  })

  it('does not resume a Check-in-paused Timer that no longer exists', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const { result } = renderHook(() => useCheckIn())
    vi.spyOn(window, 'focus').mockImplementation(() => {})

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000)
    })
    expect(result.current.isCheckInPending).toBe(true)
    const notification = notifications[0]
    act(() => {
      useTimerStore.setState({ timers: new Map(), runningTimerId: null })
    })

    await act(async () => {
      notification.onclick?.(new MouseEvent('click'))
      await Promise.resolve()
    })

    expect(api.startTimer).not.toHaveBeenCalled()
  })

  it('includes away time on resume only when the preference is enabled', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const settings = renderHook(() => useCheckIn({ manageTimers: false }))
    act(() => settings.result.current.savePreferences({ includeAwayTime: true }))
    settings.unmount()

    const { result } = renderHook(() => useCheckIn())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000 + 5000)
    })

    expect(result.current.isCheckInPending).toBe(true)
    expect(result.current.awaySeconds).toBe(5)

    api.startTimer.mockResolvedValue({
      timers: [{
        ...enabledTimer,
        elapsedSeconds: 1835,
        isRunning: true,
        startedAt: new Date().toISOString(),
      }],
    })
    let finishUpdate!: () => void
    let updateFinished = false
    api.updateTimer.mockImplementation(() => new Promise((resolve) => {
      finishUpdate = () => {
        updateFinished = true
        resolve({})
      }
    }))

    let resume: Promise<void>
    act(() => {
      resume = result.current.resumeTimer()
    })
    await Promise.resolve()
    const startedBeforeUpdateFinished = api.startTimer.mock.calls.length > 0
    finishUpdate()
    await act(async () => await resume)

    expect(startedBeforeUpdateFinished).toBe(false)
    expect(updateFinished).toBe(true)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      elapsedSeconds: 1835,
      isRunning: true,
    })
    expect(result.current.isCheckInPending).toBe(false)
  })

  it('excludes away time on resume when the preference is disabled', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const { result } = renderHook(() => useCheckIn())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000 + 5000)
    })

    await act(async () => {
      await result.current.resumeTimer()
    })

    expect(api.updateTimer).not.toHaveBeenCalled()
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      elapsedSeconds: 1830,
      isRunning: true,
    })
  })

  it('leaves a Timer paused when the person skips Check-in', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const { result } = renderHook(() => useCheckIn())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000 + 3000)
    })

    expect(result.current.isCheckInPending).toBe(true)
    act(() => result.current.skipCheckIn())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })

    expect(result.current.isCheckInPending).toBe(false)
    expect(result.current.awaySeconds).toBe(0)
    expect(api.startTimer).not.toHaveBeenCalled()
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      isRunning: false,
      startedAt: null,
    })
  })

  it('does not resume a Timer automatically when Check-in is disabled after a pause', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const { result } = renderHook(() => useCheckIn())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000)
    })
    expect(result.current.isCheckInPending).toBe(true)

    act(() => {
      useTimerStore.getState().updateTimerById('timer-a', 'step-a', { checkInDisabled: true })
    })

    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      checkInDisabled: true,
      isRunning: false,
      startedAt: null,
    })
    expect(api.startTimer).not.toHaveBeenCalled()
  })

  it('delivers Continue Timer through a service worker when the Notification constructor is unavailable', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const showNotification = vi.fn(async () => undefined)
    let messageHandler: ((event: MessageEvent) => void) | undefined
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => ({
          showNotification,
          getNotifications: vi.fn(async () => []),
        })),
        addEventListener: vi.fn((type: string, handler: (event: MessageEvent) => void) => {
          if (type === 'message') messageHandler = handler
        }),
        removeEventListener: vi.fn(),
      },
    })
    class MobileNotification {
      static permission: NotificationPermission = 'granted'
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission)
      constructor() {
        throw new TypeError('Use ServiceWorkerRegistration.showNotification() instead')
      }
    }
    vi.stubGlobal('Notification', MobileNotification)
    renderHook(() => useCheckIn())
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const initialHref = window.location.href

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })

    expect(showNotification).toHaveBeenCalledWith('Continue Timer', expect.objectContaining({
      actions: [
        { action: 'continue', title: 'Continue Timer', icon: '/favicon.svg' },
        { action: 'pause', title: 'Pause Timer', icon: '/favicon.svg' },
      ],
      data: { timerId: 'timer-a' },
    }))

    await act(async () => {
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-continue', timerId: 'timer-a' },
      }))
      await Promise.resolve()
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })
    expect(api.stopTimer).not.toHaveBeenCalled()
    expect(focus).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    expect(window.location.href).toBe(initialHref)
  })

  it('uses the updated notification worker to pause the exact running Timer during the Check-in grace period', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimers: new Map([[enabledTimer.id, enabledTimer]]),
      runningTimerId: enabledTimer.id,
    })
    mockStopTimerResponses([enabledTimer])
    const registrationNotificationClose = vi.fn()
    const registration = {
      showNotification: vi.fn(async () => undefined),
      getNotifications: vi.fn(async () => [{ close: registrationNotificationClose }]),
    }
    let messageHandler: ((event: MessageEvent) => void) | undefined
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => registration),
        addEventListener: vi.fn((type: string, handler: (event: MessageEvent) => void) => {
          if (type === 'message') messageHandler = handler
        }),
        removeEventListener: vi.fn(),
      },
    })
    renderHook(() => useCheckIn())
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })
    expect(registration.showNotification).toHaveBeenCalledWith('Continue Timer', expect.objectContaining({
      actions: expect.arrayContaining([
        { action: 'pause', title: 'Pause Timer', icon: '/favicon.svg' },
      ]),
      data: { timerId: enabledTimer.id },
    }))

    const client = {
      postMessage: vi.fn((data: { type: string; timerId: string }) => {
        messageHandler?.(new MessageEvent('message', { data }))
      }),
      focus: vi.fn(async () => undefined),
      navigate: vi.fn(async () => undefined),
    }
    let shouldActivateUpdatedWorker = false
    const skipWaiting = vi.fn(async () => {
      shouldActivateUpdatedWorker = true
    })
    const claim = vi.fn(async () => undefined)
    const loadWorker = (source: string) => {
      const listeners = new Map<string, (event: any) => void>()
      const self = {
        addEventListener: vi.fn((type: string, listener: (event: any) => void) => {
          listeners.set(type, listener)
        }),
        clients: {
          matchAll: vi.fn(async () => [client]),
          claim,
          openWindow: vi.fn(async () => undefined),
        },
        registration: { scope: 'https://example.test/Project_Tracker/' },
        skipWaiting,
      }
      new Function('self', source)(self)
      return listeners
    }

    const legacyWorker = loadWorker(`
      self.addEventListener('notificationclick', (event) => {
        if (event.action && event.action !== 'continue') return
        event.notification.close()
      })
    `)
    const updatedWorker = loadWorker(timerServiceWorker)
    let activeWorker = legacyWorker

    await act(async () => {
      let installation: Promise<void> | undefined
      updatedWorker.get('install')?.({
        waitUntil: (promise: Promise<void>) => { installation = promise },
      })
      await installation

      if (shouldActivateUpdatedWorker) {
        activeWorker = updatedWorker
        let activation: Promise<void> | undefined
        updatedWorker.get('activate')?.({
          waitUntil: (promise: Promise<void>) => { activation = promise },
        })
        await activation
      }
    })

    const workerNotificationClose = vi.fn()
    await act(async () => {
      let completion: Promise<void> | undefined
      activeWorker.get('notificationclick')?.({
        action: 'pause',
        notification: {
          data: { timerId: enabledTimer.id },
          close: workerNotificationClose,
        },
        waitUntil: (promise: Promise<void>) => { completion = promise },
      })
      await completion
      await Promise.resolve()
    })

    expect(api.stopTimer).toHaveBeenCalledTimes(1)
    expect(api.stopTimer).toHaveBeenCalledWith(enabledTimer.id)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(false)
    expect(workerNotificationClose).toHaveBeenCalled()
    expect(client.focus).not.toHaveBeenCalled()
    expect(client.navigate).not.toHaveBeenCalled()
    expect(focus).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })
    expect(api.stopTimer).toHaveBeenCalledTimes(1)
  })

  it('pauses the exact running Timer from an explicit service-worker Pause action during grace', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimers: new Map([[enabledTimer.id, enabledTimer]]),
      runningTimerId: enabledTimer.id,
    })
    const close = vi.fn()
    const registration = {
      showNotification: vi.fn(async () => undefined),
      getNotifications: vi.fn(async () => [{ close }]),
    }
    let messageHandler: ((event: MessageEvent) => void) | undefined
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => registration),
        addEventListener: vi.fn((type: string, handler: (event: MessageEvent) => void) => {
          if (type === 'message') messageHandler = handler
        }),
        removeEventListener: vi.fn(),
      },
    })
    const { result } = renderHook(() => useCheckIn())
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const initialHref = window.location.href

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })
    await act(async () => {
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-pause', timerId: 'stale-timer' },
      }))
      await Promise.resolve()
    })
    expect(api.stopTimer).not.toHaveBeenCalled()
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(true)

    await act(async () => {
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-pause', timerId: enabledTimer.id },
      }))
      await Promise.resolve()
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(32 * 60 * 1000)
    })

    expect(api.stopTimer).toHaveBeenCalledTimes(1)
    expect(api.stopTimer).toHaveBeenCalledWith(enabledTimer.id)
    expect(api.startTimer).not.toHaveBeenCalled()
    expect(result.current.isCheckInPending).toBe(false)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(false)
    expect(registration.getNotifications).toHaveBeenCalledWith({
      tag: 'timer-check-in:timer-a',
    })
    expect(close).toHaveBeenCalled()
    expect(registration.showNotification).toHaveBeenCalledTimes(1)
    expect(registration.showNotification).toHaveBeenCalledWith('Continue Timer', expect.objectContaining({
      actions: [
        { action: 'continue', title: 'Continue Timer', icon: '/favicon.svg' },
        { action: 'pause', title: 'Pause Timer', icon: '/favicon.svg' },
      ],
      data: { timerId: enabledTimer.id },
    }))
    expect(focus).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    expect(window.location.href).toBe(initialHref)
  })

  it('keeps an automatically paused Timer paused and acknowledges its Check-in from an explicit Pause action', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimers: new Map([[enabledTimer.id, enabledTimer]]),
      runningTimerId: enabledTimer.id,
    })
    const close = vi.fn()
    const registration = {
      showNotification: vi.fn(async () => undefined),
      getNotifications: vi.fn(async () => [{ close }]),
    }
    let messageHandler: ((event: MessageEvent) => void) | undefined
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => registration),
        addEventListener: vi.fn((type: string, handler: (event: MessageEvent) => void) => {
          if (type === 'message') messageHandler = handler
        }),
        removeEventListener: vi.fn(),
      },
    })
    const { result } = renderHook(() => useCheckIn())
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const initialHref = window.location.href

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000 + 5000)
    })
    expect(result.current.pendingCheckIn?.timer.id).toBe(enabledTimer.id)
    expect(api.stopTimer).toHaveBeenCalledTimes(1)

    await act(async () => {
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-pause', timerId: enabledTimer.id },
      }))
      await Promise.resolve()
    })

    expect(api.stopTimer).toHaveBeenCalledTimes(1)
    expect(api.startTimer).not.toHaveBeenCalled()
    expect(result.current.isCheckInPending).toBe(false)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(false)
    expect(close).toHaveBeenCalled()
    expect(focus).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    expect(window.location.href).toBe(initialHref)

    await act(async () => {
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-pause', timerId: enabledTimer.id },
      }))
      await Promise.resolve()
    })
    expect(api.stopTimer).toHaveBeenCalledTimes(1)
    expect(api.startTimer).not.toHaveBeenCalled()
  })

  it('resumes only the owned pending Timer from a service-worker action', async () => {
    const { timerA, timerB } = makeTimerPair(
      { projectTitle: 'Project Alpha', stepContent: 'Step Alpha' },
      { projectTitle: 'Project Beta', stepContent: 'Step Beta' }
    )
    useTimerStore.setState({
      timers: new Map([['step-a', [timerA]]]),
      runningTimers: new Map([[timerA.id, timerA]]),
      runningTimerId: timerA.id,
    })
    const settings = renderHook(() => useCheckIn({ manageTimers: false }))
    act(() => settings.result.current.savePreferences({ includeAwayTime: true }))
    settings.unmount()
    mockStopTimerResponses([timerA, timerB], {
      [timerA.id]: 1830,
      [timerB.id]: 1950,
    })
    api.startTimer.mockImplementation(async (id: string) => ({
      timers: [{
        ...(id === timerA.id ? timerA : timerB),
        isRunning: true,
        elapsedSeconds: id === timerA.id ? 1845 : 1955,
        startedAt: new Date().toISOString(),
      }],
    }))
    const closeA = vi.fn()
    const closeB = vi.fn()
    const registration = {
      showNotification: vi.fn(async () => undefined),
      getNotifications: vi.fn(async ({ tag }: { tag: string }) => {
        if (tag === 'timer-check-in:timer-a') return [{ close: closeA }]
        if (tag === 'timer-check-in:timer-b') return [{ close: closeB }]
        return []
      }),
    }
    let messageHandler: ((event: MessageEvent) => void) | undefined
    Object.defineProperty(window.navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn(async () => registration),
        addEventListener: vi.fn((type: string, handler: (event: MessageEvent) => void) => {
          if (type === 'message') messageHandler = handler
        }),
        removeEventListener: vi.fn(),
      },
    })
    const { result } = renderHook(() => useCheckIn())
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const initialHref = window.location.href

    await act(async () => {
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-continue', timerId: timerA.id },
      }))
      await vi.advanceTimersByTimeAsync(10 * 1000)
    })
    const startedTimerB = { ...timerB, startedAt: new Date().toISOString() }
    act(() => {
      useTimerStore.setState({
        timers: new Map([
          ['step-a', [timerA]],
          ['step-b', [startedTimerB]],
        ]),
        runningTimers: new Map([
          [timerA.id, timerA],
          [startedTimerB.id, startedTimerB],
        ]),
        runningTimerId: startedTimerB.id,
      })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(32 * 60 * 1000 + 5000)
    })

    expect(result.current.pendingCheckIns.map((pending) => [pending.timer.id, pending.awaySeconds])).toEqual([
      [timerA.id, 15],
      [timerB.id, 5],
    ])
    expect(registration.showNotification).toHaveBeenNthCalledWith(1, 'Continue Timer', expect.objectContaining({
      tag: 'timer-check-in:timer-a',
      data: { timerId: timerA.id },
      body: expect.stringContaining('Project Alpha · Step Alpha'),
    }))
    expect(registration.showNotification).toHaveBeenNthCalledWith(2, 'Continue Timer', expect.objectContaining({
      tag: 'timer-check-in:timer-b',
      data: { timerId: timerB.id },
      body: expect.stringContaining('Project Beta · Step Beta'),
    }))
    expect(api.startTimer).not.toHaveBeenCalled()

    await act(async () => {
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-continue', timerId: 'unowned-timer' },
      }))
      await Promise.resolve()
    })
    expect(registration.getNotifications).not.toHaveBeenCalled()
    expect(api.startTimer).not.toHaveBeenCalled()
    expect(api.updateTimer).not.toHaveBeenCalled()

    await act(async () => {
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-continue', timerId: timerB.id },
      }))
      await Promise.resolve()
    })

    expect(api.updateTimer).toHaveBeenCalledTimes(1)
    expect(api.updateTimer).toHaveBeenCalledWith(timerB.id, { elapsedSeconds: 1955 })
    expect(api.startTimer).toHaveBeenCalledTimes(1)
    expect(api.startTimer).toHaveBeenCalledWith(timerB.id)
    expect(registration.getNotifications).toHaveBeenCalledTimes(1)
    expect(registration.getNotifications).toHaveBeenCalledWith({ tag: 'timer-check-in:timer-b' })
    expect(closeB).toHaveBeenCalled()
    expect(closeA).not.toHaveBeenCalled()
    expect(result.current.pendingCheckIns).toHaveLength(1)
    expect(result.current.pendingCheckIn?.timer.id).toBe(timerA.id)
    expect(result.current.awaySeconds).toBe(15)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(false)
    expect(useTimerStore.getState().timers.get('step-b')?.[0]?.isRunning).toBe(true)
    expect(focus).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    expect(window.location.href).toBe(initialHref)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
      messageHandler?.(new MessageEvent('message', {
        data: { type: 'timer-check-in-continue', timerId: timerB.id },
      }))
      await Promise.resolve()
    })
    expect(api.updateTimer).toHaveBeenCalledTimes(1)
    expect(api.startTimer).toHaveBeenCalledTimes(1)
    expect(result.current.pendingCheckIn?.timer.id).toBe(timerA.id)
    expect(result.current.awaySeconds).toBe(18)
  })

  it('keeps independent intervals and grace periods when another Timer starts later', async () => {
    const { timerA, timerB } = makeTimerPair(
      { description: 'Timer Alpha' },
      { description: 'Timer Beta' }
    )
    useTimerStore.setState({
      timers: new Map([['step-a', [timerA]]]),
      runningTimers: new Map([[timerA.id, timerA]]),
      runningTimerId: timerA.id,
      loadRunningTimers: vi.fn(),
    })
    mockStopTimerResponses([timerA, timerB], 1830)
    renderHook(() => useCheckIn())
    render(createElement(RunningTimerSummary, { isAdmin: true }))

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    })
    act(() => {
      useTimerStore.setState({
        timers: new Map([
          ['step-a', [timerA]],
          ['step-b', [timerB]],
        ]),
        runningTimers: new Map([
          [timerA.id, timerA],
          [timerB.id, timerB],
        ]),
        runningTimerId: timerB.id,
      })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20 * 60 * 1000)
    })

    expect(notifications).toHaveLength(1)
    expect(notifications[0].options?.data).toEqual({ timerId: timerA.id })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })

    expect(api.stopTimer).toHaveBeenCalledTimes(1)
    expect(api.stopTimer).toHaveBeenCalledWith(timerA.id)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(false)
    expect(useTimerStore.getState().timers.get('step-b')?.[0]?.isRunning).toBe(true)
    expect(screen.queryByRole('region', { name: 'Running timer: Timer Alpha' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Running timer: Timer Beta' })).toBeTruthy()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8 * 60 * 1000)
    })
    expect(notifications).toHaveLength(2)
    expect(notifications[1].options?.data).toEqual({ timerId: timerB.id })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })
    expect(api.stopTimer).toHaveBeenCalledTimes(2)
    expect(api.stopTimer).toHaveBeenCalledWith(timerB.id)
    expect(screen.getByRole('region', { name: 'Paused timer: Timer Beta' })).toBeTruthy()
  })

  it('disables and re-enables one canonical Timer without restarting another Timer\'s interval', async () => {
    const { timerA, timerB } = makeTimerPair()
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [timerA]],
        ['step-b', [timerB]],
      ]),
      runningTimers: new Map([
        [timerA.id, timerA],
        [timerB.id, timerB],
      ]),
      runningTimerId: timerA.id,
    })
    mockStopTimerResponses([timerA, timerB], 1830)
    renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
      await useTimerStore.getState().updateTimerById(timerA.id, timerA.stepId, { checkInDisabled: true })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20 * 60 * 1000)
    })

    expect(notifications).toHaveLength(1)
    expect(notifications[0].options?.data).toEqual({ timerId: timerB.id })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })
    expect(api.stopTimer).toHaveBeenCalledTimes(1)
    expect(api.stopTimer).toHaveBeenCalledWith(timerB.id)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(true)

    await act(async () => {
      await useTimerStore.getState().updateTimerById(timerA.id, timerA.stepId, { checkInDisabled: false })
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 - 1)
    })
    expect(notifications).toHaveLength(1)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(notifications).toHaveLength(2)
    expect(notifications[1].options?.data).toEqual({ timerId: timerA.id })
    expect(api.stopTimer).toHaveBeenCalledTimes(1)
  })

  it('tracks away time independently and resumes a targeted non-active pending Timer', async () => {
    const { timerA, timerB } = makeTimerPair()
    useTimerStore.setState({
      timers: new Map([['step-a', [timerA]]]),
      runningTimers: new Map([[timerA.id, timerA]]),
      runningTimerId: timerA.id,
    })
    const settings = renderHook(() => useCheckIn({ manageTimers: false }))
    act(() => settings.result.current.savePreferences({ includeAwayTime: true }))
    settings.unmount()
    mockStopTimerResponses([timerA, timerB], {
      [timerA.id]: 1830,
      [timerB.id]: 1950,
    })
    api.startTimer.mockImplementation(async (id: string) => ({
      timers: [{
        ...(id === timerA.id ? timerA : timerB),
        isRunning: true,
        elapsedSeconds: id === timerA.id ? 1842 : 1952,
        startedAt: new Date().toISOString(),
      }],
    }))
    const { result } = renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 1000)
    })
    const startedTimerB = { ...timerB, startedAt: new Date().toISOString() }
    act(() => {
      useTimerStore.setState({
        timers: new Map([
          ['step-a', [timerA]],
          ['step-b', [startedTimerB]],
        ]),
        runningTimers: new Map([
          [timerA.id, timerA],
          [startedTimerB.id, startedTimerB],
        ]),
        runningTimerId: startedTimerB.id,
      })
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(32 * 60 * 1000 + 2000)
    })

    expect(result.current.pendingCheckIns).toHaveLength(2)
    expect(result.current.pendingCheckIns.map((pending) => [pending.timer.id, pending.awaySeconds])).toEqual([
      [timerA.id, 12],
      [timerB.id, 2],
    ])

    await act(async () => {
      await result.current.resumeTimer(timerB.id)
    })

    expect(api.updateTimer).toHaveBeenCalledTimes(1)
    expect(api.updateTimer).toHaveBeenCalledWith(timerB.id, { elapsedSeconds: 1952 })
    expect(api.startTimer).toHaveBeenCalledWith(timerB.id)
    expect(result.current.pendingCheckIns).toHaveLength(1)
    expect(result.current.pendingCheckIn?.timer.id).toBe(timerA.id)
    expect(result.current.awaySeconds).toBe(12)
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      isRunning: false,
      elapsedSeconds: 1830,
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(result.current.awaySeconds).toBe(15)

    act(() => result.current.skipCheckIn(timerA.id))
    expect(result.current.pendingCheckIns).toHaveLength(0)
    expect(api.startTimer).not.toHaveBeenCalledWith(timerA.id)
  })

  it('queues coincident in-app Check-ins one identified modal at a time when notifications are denied', async () => {
    const { timerA, timerB } = makeTimerPair(
      {
        description: 'Timer Alpha',
        projectTitle: 'Project Alpha',
        stepContent: 'Step Alpha',
      },
      {
        description: 'Timer Beta',
        projectTitle: 'Project Beta',
        stepContent: 'Step Beta',
      }
    )
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [timerA]],
        ['step-b', [timerB]],
      ]),
      runningTimers: new Map([
        [timerA.id, timerA],
        [timerB.id, timerB],
      ]),
      runningTimerId: timerA.id,
    })
    mockStopTimerResponses([timerA, timerB], 1830)
    api.startTimer.mockImplementation(async (id: string) => ({
      timers: [{
        ...(id === timerA.id ? timerA : timerB),
        isRunning: true,
        elapsedSeconds: 1830,
        startedAt: new Date().toISOString(),
      }],
    }))
    FakeNotification.permission = 'denied'
    render(createElement(CheckInModalHarness))

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000 + 3000)
    })

    expect(notifications).toHaveLength(0)
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('dialog', {
      name: 'Check-in for Project Alpha · Step Alpha · Timer timer-a',
    })).toBeTruthy()
    expect(screen.getByText('3s')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('dialog', {
      name: 'Check-in for Project Beta · Step Beta · Timer timer-b',
    })).toBeTruthy()
    expect(screen.getByText('3s')).toBeTruthy()
    expect(api.startTimer).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Resume Timer' }))
    await act(async () => {
      await Promise.resolve()
    })

    expect(api.startTimer).toHaveBeenCalledTimes(1)
    expect(api.startTimer).toHaveBeenCalledWith(timerB.id)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(false)
    expect(useTimerStore.getState().timers.get('step-b')?.[0]?.isRunning).toBe(true)
  })

  it('retains and resumes a discovered pending Timer without a loaded Step row', async () => {
    const discoveredTimer = {
      ...timer,
      checkInDisabled: false,
      projectTitle: 'Discovered Project',
      stepContent: 'Unloaded Step',
    }
    useTimerStore.setState({
      timers: new Map(),
      runningTimers: new Map([[discoveredTimer.id, discoveredTimer]]),
      runningTimerId: discoveredTimer.id,
    })
    api.stopTimer.mockResolvedValue({
      timer: {
        ...discoveredTimer,
        isRunning: false,
        startedAt: null,
        elapsedSeconds: 1830,
      },
    })
    api.startTimer.mockResolvedValue({
      timers: [{
        ...discoveredTimer,
        elapsedSeconds: 1830,
        isRunning: true,
        startedAt: new Date().toISOString(),
      }],
    })
    const { result } = renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000 + 5000)
    })

    expect(result.current.isCheckInPending).toBe(true)
    expect(result.current.pendingCheckIn?.timer).toMatchObject({
      id: discoveredTimer.id,
      projectTitle: 'Discovered Project',
      stepContent: 'Unloaded Step',
    })

    await act(async () => {
      await result.current.resumeTimer()
    })

    expect(api.startTimer).toHaveBeenCalledWith(discoveredTimer.id)
    expect(result.current.isCheckInPending).toBe(false)
    expect(useTimerStore.getState().runningTimers.get(discoveredTimer.id)).toMatchObject({
      isRunning: true,
      projectTitle: 'Discovered Project',
      stepContent: 'Unloaded Step',
    })
  })

  it('cancels Check-in effects when the canonical running collection is cleared', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimers: new Map([[enabledTimer.id, enabledTimer]]),
      runningTimerId: enabledTimer.id,
    })
    renderHook(() => useCheckIn())

    act(() => useTimerStore.getState().clearRunningTimers())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(32 * 60 * 1000)
    })

    expect(notifications).toHaveLength(0)
    expect(api.stopTimer).not.toHaveBeenCalled()
  })

  it('pauses the running Timer with a keepalive request when the browser page closes', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimers: new Map([[enabledTimer.id, enabledTimer]]),
      runningTimerId: enabledTimer.id,
    })
    renderHook(() => useCheckIn())

    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })

    expect(api.stopTimer).toHaveBeenCalledWith('timer-a', { keepalive: true })
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      isRunning: false,
      startedAt: null,
    })
  })

  it('pauses every canonical running Timer on page hide and preserves a paused Timer\'s pending Check-in', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimers: new Map([[enabledTimer.id, enabledTimer]]),
      runningTimerId: enabledTimer.id,
    })
    const { result } = renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000 + 2 * 60 * 1000 + 5000)
    })
    expect(result.current.isCheckInPending).toBe(true)
    expect(result.current.awaySeconds).toBe(5)

    const checkInPausedTimer = useTimerStore.getState().timers.get('step-a')![0]
    const { timerA: checkInDisabledTimer, timerB: discoveredTimer } = makeTimerPair(
      { id: 'timer-b', stepId: 'step-b', projectId: 'project-b', checkInDisabled: true },
      { id: 'timer-c', stepId: 'step-c', projectId: 'project-c' }
    )
    act(() => {
      useTimerStore.setState({
        timers: new Map([
          ['step-a', [checkInPausedTimer]],
          ['step-b', [checkInDisabledTimer]],
        ]),
        runningTimers: new Map([
          [checkInDisabledTimer.id, checkInDisabledTimer],
          [discoveredTimer.id, discoveredTimer],
        ]),
        runningTimerId: null,
      })
    })
    api.stopTimer.mockClear()
    mockStopTimerResponses([checkInDisabledTimer, discoveredTimer])

    act(() => {
      window.dispatchEvent(new Event('pagehide'))
    })

    expect(api.stopTimer).toHaveBeenCalledTimes(2)
    expect(api.stopTimer).toHaveBeenCalledWith('timer-b', { keepalive: true })
    expect(api.stopTimer).toHaveBeenCalledWith('timer-c', { keepalive: true })
    expect(useTimerStore.getState().runningTimers.size).toBe(0)
    expect(useTimerStore.getState().timers.get('step-b')?.[0]).toMatchObject({
      isRunning: false,
      startedAt: null,
    })
    expect(result.current.isCheckInPending).toBe(true)
    expect(result.current.awaySeconds).toBe(5)
  })
})
