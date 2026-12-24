import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Timer } from '../types'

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

const notifications: FakeNotification[] = []

class FakeNotification {
  static permission: NotificationPermission = 'granted'
  static requestPermission = vi.fn(async () => 'granted' as NotificationPermission)
  onclick: ((event: MouseEvent) => void) | null = null
  readonly close = vi.fn()
  readonly title: string
  readonly options?: NotificationOptions

  constructor(title: string, options?: NotificationOptions) {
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
    useTimerStore.setState({
      timers: new Map([['step-a', [{ ...timer }]]]),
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

  it('cancels the grace-period pause when the person clicks the notification', async () => {
    const enabledTimer = { ...timer, checkInDisabled: false }
    useTimerStore.setState({
      timers: new Map([['step-a', [enabledTimer]]]),
      runningTimerId: enabledTimer.id,
    })
    const { result } = renderHook(() => useCheckIn())
    vi.spyOn(window, 'focus').mockImplementation(() => {})

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })
    expect(notifications).toHaveLength(1)

    act(() => {
      notifications[0].onclick?.(new MouseEvent('click'))
    })
    expect(notifications[0].close).toHaveBeenCalled()
    expect(result.current.isCheckInPending).toBe(false)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2 * 60 * 1000)
    })
    expect(api.stopTimer).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60 * 1000)
    })
    expect(notifications).toHaveLength(2)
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
})
