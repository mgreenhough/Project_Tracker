import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from './useAuth'
import { useCheckIn } from './useCheckIn'
import { useProjectStore } from '../store/useProjectStore'
import { useTimerStore } from '../store/useTimerStore'
import type { Timer } from '../types'

const runningTimer: Timer = {
  id: 'timer-private',
  stepId: 'step-private',
  projectId: 'project-private',
  description: 'Private active work',
  elapsedSeconds: 30,
  isRunning: true,
  startedAt: '2025-01-01T00:00:00.000Z',
  checkInDisabled: false,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  projectTitle: 'Private Project',
  stepContent: 'Private Step',
}

const originalStopTimerById = useTimerStore.getState().stopTimerById

function makeAdminToken(): string {
  const payload = btoa(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
    sub: 'admin-1',
    email: 'admin@example.com',
    role: 'admin',
  }))
  return `${btoa(JSON.stringify({ alg: 'none' }))}.${payload}.signature`
}

function seedPrivateTimerState() {
  useTimerStore.setState({
    timers: new Map([[runningTimer.stepId, [runningTimer]]]),
    runningTimers: new Map([[runningTimer.id, runningTimer]]),
    runningTimerId: runningTimer.id,
    error: null,
  })
}

describe('authentication Timer cleanup', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem('accessToken', makeAdminToken())
    useProjectStore.setState({ isAdmin: false })
    seedPrivateTimerState()
  })

  afterEach(() => {
    cleanup()
    useTimerStore.setState({ stopTimerById: originalStopTimerById })
    vi.restoreAllMocks()
    vi.useRealTimers()
    localStorage.clear()
  })

  it('clears discovered running state on logout', async () => {
    const { result } = renderHook(() => useAuth())
    await waitFor(() => expect(result.current.isAdmin).toBe(true))

    act(() => result.current.logout())

    expect(result.current.isAdmin).toBe(false)
    expect(useTimerStore.getState().runningTimers.size).toBe(0)
    expect(useTimerStore.getState().runningTimerId).toBeNull()
    expect(localStorage.getItem('accessToken')).toBeNull()
  })

  it('clears pending Check-in context and away time on logout', async () => {
    const auth = renderHook(() => useAuth())
    await waitFor(() => expect(auth.result.current.isAdmin).toBe(true))
    seedPrivateTimerState()
    useTimerStore.setState({
      stopTimerById: vi.fn(async () => {
        const pausedTimer = {
          ...runningTimer,
          isRunning: false,
          startedAt: null,
          elapsedSeconds: 1950,
        }
        useTimerStore.setState({
          timers: new Map([[pausedTimer.stepId, [pausedTimer]]]),
          runningTimers: new Map(),
          runningTimerId: null,
        })
      }),
    })
    vi.useFakeTimers()
    const checkIn = renderHook(() => useCheckIn())

    await act(async () => {
      await vi.advanceTimersByTimeAsync(32 * 60 * 1000 + 5000)
    })
    expect(checkIn.result.current.pendingCheckIn?.timer).toMatchObject({
      id: runningTimer.id,
      projectTitle: 'Private Project',
      stepContent: 'Private Step',
    })
    expect(checkIn.result.current.awaySeconds).toBe(5)

    act(() => auth.result.current.logout())

    expect(checkIn.result.current.isCheckInPending).toBe(false)
    expect(checkIn.result.current.pendingCheckIns).toEqual([])
    expect(checkIn.result.current.awaySeconds).toBe(0)
  })

  it('clears discovered running state when authentication is lost', async () => {
    const visibilityState = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    const { result } = renderHook(() => useAuth())
    await waitFor(() => expect(result.current.isAdmin).toBe(true))
    seedPrivateTimerState()

    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    visibilityState.mockReturnValue('visible')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    await waitFor(() => expect(result.current.isAdmin).toBe(false))
    expect(useTimerStore.getState().runningTimers.size).toBe(0)
    expect(useTimerStore.getState().runningTimerId).toBeNull()
  })
})
