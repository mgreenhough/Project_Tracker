import { beforeEach, describe, expect, it, vi } from 'vitest'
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

import { useTimerStore } from './useTimerStore'

function makeTimer(overrides: Partial<Timer> & Pick<Timer, 'id' | 'stepId'>): Timer {
  const { id, stepId, ...timerOverrides } = overrides
  return {
    id,
    stepId,
    projectId: 'project-1',
    description: id,
    elapsedSeconds: 0,
    isRunning: false,
    startedAt: null,
    checkInDisabled: false,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...timerOverrides,
  }
}

describe('Timer lifecycle store', () => {
  const stoppedTimer = makeTimer({
    id: 'timer-a',
    stepId: 'step-a',
    elapsedSeconds: 41,
  })
  const runningTimer = makeTimer({
    id: 'timer-b',
    stepId: 'step-b',
    isRunning: true,
    startedAt: '2025-01-01T00:00:00.000Z',
  })

  beforeEach(() => {
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [makeTimer({
          id: 'timer-a',
          stepId: 'step-a',
          isRunning: true,
          startedAt: '2025-01-01T00:00:00.000Z',
          elapsedSeconds: 30,
        })]],
        ['step-b', [makeTimer({ id: 'timer-b', stepId: 'step-b', elapsedSeconds: 12 })]],
      ]),
      runningTimerId: 'timer-a',
      projectTotals: new Map(),
      isLoading: false,
      error: null,
    })
    api.fetchTimers.mockResolvedValue({ timers: [] })
    api.fetchProjectTotalTime.mockResolvedValue({ totalSeconds: 0 })
  })

  it('reconciles every Timer returned by a successful start', async () => {
    api.startTimer.mockResolvedValue({ timers: [stoppedTimer, runningTimer] })

    await useTimerStore.getState().startTimerById('timer-b', 'step-b')

    const state = useTimerStore.getState()
    expect(state.timers.get('step-a')?.[0]).toMatchObject({
      id: 'timer-a',
      isRunning: false,
      startedAt: null,
      elapsedSeconds: 41,
    })
    expect(state.timers.get('step-b')?.[0]).toMatchObject({
      id: 'timer-b',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
    })
    expect(state.runningTimerId).toBe('timer-b')
    expect(state.error).toBeNull()
  })

  it('refreshes known Step timers and reports the error when starting fails', async () => {
    const canonicalTimer = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 30,
    })
    api.startTimer.mockRejectedValue(new Error('Network unavailable'))
    api.fetchTimers.mockImplementation(async (stepId: string) => ({
      timers: stepId === 'step-a' ? [canonicalTimer] : [makeTimer({ id: 'timer-b', stepId: 'step-b' })],
    }))

    await useTimerStore.getState().startTimerById('timer-b', 'step-b')
    await vi.waitFor(() => {
      expect(useTimerStore.getState().timers.get('step-a')?.[0]?.isRunning).toBe(true)
    })

    const state = useTimerStore.getState()
    expect(state.runningTimerId).toBe('timer-a')
    expect(state.error).toBe('Network unavailable')
  })

  it('preserves the elapsed time returned when stopping a Timer', async () => {
    const running = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: new Date(Date.now() - 10_000).toISOString(),
      elapsedSeconds: 30,
    })
    useTimerStore.setState({
      timers: new Map([['step-a', [running]]]),
      runningTimerId: running.id,
    })
    api.stopTimer.mockResolvedValue({
      timer: { ...running, isRunning: false, startedAt: null, elapsedSeconds: 40 },
    })

    await useTimerStore.getState().stopTimerById(running.id, running.stepId)

    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      elapsedSeconds: 40,
      isRunning: false,
      startedAt: null,
    })
    expect(useTimerStore.getState().runningTimerId).toBeNull()
  })

  it('resets a Timer to zero and clears its running state', async () => {
    const running = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 42,
    })
    useTimerStore.setState({
      timers: new Map([['step-a', [running]]]),
      runningTimerId: running.id,
    })
    api.resetTimer.mockResolvedValue({
      timer: { ...running, elapsedSeconds: 0, isRunning: false, startedAt: null },
    })

    await useTimerStore.getState().resetTimerById(running.id, running.stepId)

    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      elapsedSeconds: 0,
      isRunning: false,
      startedAt: null,
    })
    expect(useTimerStore.getState().runningTimerId).toBeNull()
  })
})
