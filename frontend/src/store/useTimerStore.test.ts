import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Timer } from '../types'

const api = vi.hoisted(() => ({
  fetchTimers: vi.fn(),
  fetchRunningTimers: vi.fn(),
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
  const runningTimer = makeTimer({
    id: 'timer-b',
    stepId: 'step-b',
    isRunning: true,
    startedAt: '2025-01-01T00:00:00.000Z',
  })

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2025-01-01T00:00:10.000Z'))
    const timerA = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 30,
    })
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [timerA]],
        ['step-b', [makeTimer({ id: 'timer-b', stepId: 'step-b', elapsedSeconds: 12 })]],
      ]),
      runningTimers: new Map([[timerA.id, timerA]]),
      runningTimerId: 'timer-a',
      projectTotals: new Map(),
      isLoading: false,
      error: null,
    })
    api.fetchTimers.mockResolvedValue({ timers: [] })
    api.fetchProjectTotalTime.mockResolvedValue({ totalSeconds: 0 })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('replaces stale and duplicate running membership from one application-wide snapshot and merges Step records', async () => {
    const loadedTimer = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 30,
    })
    const discoveredA: Timer = {
      ...loadedTimer,
      elapsedSeconds: 35,
      projectTitle: 'Private Project',
      stepContent: 'Loaded Step',
    }
    const discoveredB: Timer = {
      ...makeTimer({
        id: 'timer-b',
        stepId: 'step-b',
        projectId: 'project-deleted',
        isRunning: true,
        startedAt: '2025-01-01T00:00:05.000Z',
        elapsedSeconds: 12,
      }),
      projectTitle: 'Deleted Project',
      stepContent: 'Unmounted Step',
    }
    const pausedTimer = makeTimer({ id: 'timer-paused', stepId: 'step-paused' })
    const staleTimer = makeTimer({
      id: 'timer-stale',
      stepId: 'step-stale',
      isRunning: true,
      startedAt: '2024-12-31T00:00:00.000Z',
    })
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [loadedTimer]],
        ['step-paused', [pausedTimer]],
      ]),
      runningTimers: new Map([[staleTimer.id, staleTimer]]),
      runningTimerId: staleTimer.id,
    })
    api.fetchRunningTimers.mockResolvedValue({ timers: [discoveredB, discoveredA, discoveredB] })

    await useTimerStore.getState().loadRunningTimers()

    const state = useTimerStore.getState()
    expect(api.fetchRunningTimers).toHaveBeenCalledTimes(1)
    expect(api.fetchTimers).toHaveBeenCalledWith('step-stale')
    expect(Array.from(state.runningTimers.keys())).toEqual(['timer-b', 'timer-a'])
    expect(state.runningTimers.get('timer-b')).toEqual(discoveredB)
    expect(state.timers.get('step-a')).toEqual([discoveredA])
    expect(state.timers.get('step-b')).toEqual([discoveredB])
    expect(state.timers.get('step-paused')).toEqual([pausedTimer])
    expect(state.runningTimerId).toBe('timer-b')
    expect(state.isLoading).toBe(false)
    expect(state.error).toBeNull()
  })

  it('retains discovery context when an existing per-Step load completes', async () => {
    const discovered = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      projectTitle: 'Private Project',
      stepContent: 'Unmounted Step',
    })
    useTimerStore.setState({
      timers: new Map([['step-a', [discovered]]]),
      runningTimers: new Map([[discovered.id, discovered]]),
      runningTimerId: discovered.id,
    })
    api.fetchTimers.mockResolvedValue({
      timers: [{ ...discovered, projectTitle: undefined, stepContent: undefined }],
    })

    await useTimerStore.getState().loadTimers('step-a')

    expect(useTimerStore.getState().runningTimers.get(discovered.id)).toMatchObject({
      projectTitle: 'Private Project',
      stepContent: 'Unmounted Step',
    })
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      projectTitle: 'Private Project',
      stepContent: 'Unmounted Step',
    })
  })

  it('keeps unrelated discovered running Timers when one Step reloads', async () => {
    const loadedTimer = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 30,
    })
    const discoveredTimer = makeTimer({
      id: 'timer-b',
      stepId: 'step-unloaded',
      isRunning: true,
      startedAt: '2025-01-01T00:00:05.000Z',
      projectTitle: 'Private Project',
      stepContent: 'Unloaded Step',
    })
    useTimerStore.setState({
      timers: new Map([['step-a', [loadedTimer]]]),
      runningTimers: new Map([
        [loadedTimer.id, loadedTimer],
        [discoveredTimer.id, discoveredTimer],
      ]),
      runningTimerId: discoveredTimer.id,
    })
    api.fetchTimers.mockResolvedValue({
      timers: [{ ...loadedTimer, elapsedSeconds: 35 }],
    })

    await useTimerStore.getState().loadTimers('step-a')

    const state = useTimerStore.getState()
    expect(state.runningTimers.get('timer-a')?.elapsedSeconds).toBe(35)
    expect(state.runningTimers.get('timer-b')).toEqual(discoveredTimer)
    expect(state.runningTimerId).toBe('timer-b')
  })

  it('preserves discovered work context across pause and continue responses', async () => {
    const discovered = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 30,
      projectTitle: 'Deleted Project',
      stepContent: 'Unmounted Step',
    })
    useTimerStore.setState({
      timers: new Map([['step-a', [discovered]]]),
      runningTimers: new Map([[discovered.id, discovered]]),
      runningTimerId: discovered.id,
    })
    api.stopTimer.mockResolvedValue({
      timer: {
        ...discovered,
        isRunning: false,
        startedAt: null,
        elapsedSeconds: 40,
        projectTitle: undefined,
        stepContent: undefined,
      },
    })

    await useTimerStore.getState().stopTimerById({ id: discovered.id, stepId: discovered.stepId })

    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      isRunning: false,
      elapsedSeconds: 40,
      projectTitle: 'Deleted Project',
      stepContent: 'Unmounted Step',
    })

    api.startTimer.mockResolvedValue({
      timers: [{
        ...discovered,
        elapsedSeconds: 40,
        projectTitle: undefined,
        stepContent: undefined,
      }],
    })
    await useTimerStore.getState().startTimerById({ id: discovered.id, stepId: discovered.stepId })

    expect(useTimerStore.getState().runningTimers.get(discovered.id)).toMatchObject({
      isRunning: true,
      elapsedSeconds: 40,
      projectTitle: 'Deleted Project',
      stepContent: 'Unmounted Step',
    })
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toMatchObject({
      projectTitle: 'Deleted Project',
      stepContent: 'Unmounted Step',
    })
  })

  it('merges a one-record start response without stopping or dropping another running Timer', async () => {
    const originalA = useTimerStore.getState().timers.get('step-a')?.[0]
    api.startTimer.mockResolvedValue({ timers: [runningTimer] })

    await useTimerStore.getState().startTimerById({ id: 'timer-b', stepId: 'step-b' })

    const state = useTimerStore.getState()
    expect(state.timers.get('step-a')?.[0]).toEqual(originalA)
    expect(state.timers.get('step-b')?.[0]).toMatchObject({
      id: 'timer-b',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
    })
    expect(Array.from(state.runningTimers.keys())).toEqual(['timer-a', 'timer-b'])
    expect(state.runningTimerId).toBe('timer-b')
    expect(state.error).toBeNull()
  })

  it('does not restart an already-running Timer while its start request is pending', async () => {
    const original = useTimerStore.getState().timers.get('step-a')?.[0]!
    let finishStart!: (value: { timers: Timer[] }) => void
    api.startTimer.mockImplementation(() => new Promise<{ timers: Timer[] }>((resolve) => {
      finishStart = resolve
    }))

    const pending = useTimerStore.getState().startTimerById({ id: original.id, stepId: original.stepId })

    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toBe(original)
    expect(useTimerStore.getState().runningTimers.get(original.id)).toBe(original)
    finishStart({ timers: [original] })
    await pending
    expect(useTimerStore.getState().timers.get('step-a')?.[0]).toBe(original)
  })

  it('refreshes the complete running snapshot when updating a running Timer fails', async () => {
    const authoritativeTimer = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 30,
    })
    api.updateTimer.mockRejectedValue(new Error('Update unavailable'))
    api.fetchRunningTimers.mockResolvedValue({ timers: [authoritativeTimer] })
    api.fetchTimers.mockResolvedValue({ timers: [authoritativeTimer] })

    const updated = await useTimerStore.getState().updateTimerById('timer-a', 'step-a', { elapsedSeconds: 99 })

    expect(updated).toBe(false)
    expect(api.fetchRunningTimers).toHaveBeenCalledTimes(1)
    expect(api.fetchTimers).toHaveBeenCalledWith('step-a')
    expect(useTimerStore.getState().timers.get('step-a')?.[0]?.elapsedSeconds).toBe(30)
    expect(useTimerStore.getState().runningTimers.get('timer-a')?.elapsedSeconds).toBe(30)
    expect(useTimerStore.getState().error).toBe('Update unavailable')
  })

  it('refreshes the complete running snapshot and reports the error when starting fails', async () => {
    const canonicalTimer = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 30,
    })
    const unrelatedRunningTimer = makeTimer({
      id: 'timer-c',
      stepId: 'step-c',
      isRunning: true,
      startedAt: '2025-01-01T00:00:05.000Z',
      projectTitle: 'Unloaded Project',
      stepContent: 'Unloaded Step',
    })
    const authoritativeTarget = makeTimer({ id: 'timer-b', stepId: 'step-b', elapsedSeconds: 12 })
    api.startTimer.mockRejectedValue(new Error('Network unavailable'))
    api.fetchRunningTimers.mockResolvedValue({ timers: [canonicalTimer, unrelatedRunningTimer] })
    api.fetchTimers.mockResolvedValue({ timers: [authoritativeTarget] })

    await useTimerStore.getState().startTimerById({ id: 'timer-b', stepId: 'step-b' })

    const state = useTimerStore.getState()
    expect(api.fetchRunningTimers).toHaveBeenCalledTimes(1)
    expect(api.fetchTimers).toHaveBeenCalledWith('step-b')
    expect(Array.from(state.runningTimers.keys())).toEqual(['timer-a', 'timer-c'])
    expect(state.runningTimers.get('timer-c')).toEqual(unrelatedRunningTimer)
    expect(state.timers.get('step-c')).toEqual([unrelatedRunningTimer])
    expect(state.timers.get('step-b')).toEqual([authoritativeTarget])
    expect(state.runningTimerId).toBe('timer-a')
    expect(state.error).toBe('Network unavailable')
  })

  it('preserves returned elapsed time and another running Timer when stopping a target', async () => {
    const running = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: new Date(Date.now() - 10_000).toISOString(),
      elapsedSeconds: 30,
    })
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [running]],
        ['step-b', [runningTimer]],
      ]),
      runningTimers: new Map([
        [running.id, running],
        [runningTimer.id, runningTimer],
      ]),
      runningTimerId: running.id,
    })
    let finishStop!: (value: { timer: Timer }) => void
    api.stopTimer.mockImplementation(() => new Promise<{ timer: Timer }>((resolve) => {
      finishStop = resolve
    }))

    const pending = useTimerStore.getState().stopTimerById({ id: running.id, stepId: running.stepId })

    const optimistic = useTimerStore.getState()
    expect(optimistic.timers.get('step-a')?.[0]).toMatchObject({
      elapsedSeconds: 40,
      isRunning: false,
      startedAt: null,
    })
    expect(optimistic.timers.get('step-b')?.[0]).toEqual(runningTimer)
    expect(Array.from(optimistic.runningTimers.keys())).toEqual(['timer-b'])

    finishStop({
      timer: { ...running, isRunning: false, startedAt: null, elapsedSeconds: 40 },
    })
    await pending

    const state = useTimerStore.getState()
    expect(state.timers.get('step-a')?.[0]).toMatchObject({
      elapsedSeconds: 40,
      isRunning: false,
      startedAt: null,
    })
    expect(state.timers.get('step-b')?.[0]).toEqual(runningTimer)
    expect(Array.from(state.runningTimers.keys())).toEqual(['timer-b'])
    expect(state.runningTimerId).toBe('timer-b')
  })

  it('resets only the target Timer and preserves another running Timer', async () => {
    const running = makeTimer({
      id: 'timer-a',
      stepId: 'step-a',
      isRunning: true,
      startedAt: '2025-01-01T00:00:00.000Z',
      elapsedSeconds: 42,
    })
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [running]],
        ['step-b', [runningTimer]],
      ]),
      runningTimers: new Map([
        [running.id, running],
        [runningTimer.id, runningTimer],
      ]),
      runningTimerId: running.id,
    })
    api.resetTimer.mockResolvedValue({
      timer: { ...running, elapsedSeconds: 0, isRunning: false, startedAt: null },
    })

    await useTimerStore.getState().resetTimerById({ id: running.id, stepId: running.stepId })

    const state = useTimerStore.getState()
    expect(state.timers.get('step-a')?.[0]).toMatchObject({
      elapsedSeconds: 0,
      isRunning: false,
      startedAt: null,
    })
    expect(state.timers.get('step-b')?.[0]).toEqual(runningTimer)
    expect(Array.from(state.runningTimers.keys())).toEqual(['timer-b'])
    expect(state.runningTimerId).toBe('timer-b')
  })

  it('deletes only the target Timer from loaded and running state', async () => {
    const timerA = useTimerStore.getState().timers.get('step-a')?.[0]!
    const timerB = makeTimer({
      id: 'timer-b',
      stepId: 'step-b',
      isRunning: true,
      startedAt: '2025-01-01T00:00:10.000Z',
      elapsedSeconds: 12,
    })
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
    api.deleteTimer.mockResolvedValue(null)

    await useTimerStore.getState().removeTimer({ id: timerB.id, stepId: timerB.stepId })

    const state = useTimerStore.getState()
    expect(state.timers.get('step-a')?.[0]).toEqual(timerA)
    expect(state.timers.get('step-b')).toEqual([])
    expect(Array.from(state.runningTimers.keys())).toEqual(['timer-a'])
    expect(state.runningTimerId).toBe('timer-a')
    expect(api.deleteTimer).toHaveBeenCalledWith('timer-b')
  })

  it('restores all authoritative running Timers and reports a failed delete', async () => {
    const timerA = useTimerStore.getState().timers.get('step-a')?.[0]!
    const timerB = makeTimer({
      id: 'timer-b',
      stepId: 'step-b',
      isRunning: true,
      startedAt: '2025-01-01T00:00:10.000Z',
      elapsedSeconds: 12,
    })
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
    api.deleteTimer.mockRejectedValue(new Error('Delete unavailable'))
    api.fetchRunningTimers.mockResolvedValue({ timers: [timerA, timerB] })
    api.fetchTimers.mockResolvedValue({ timers: [timerB] })

    await useTimerStore.getState().removeTimer({ id: timerB.id, stepId: timerB.stepId })

    const state = useTimerStore.getState()
    expect(api.fetchRunningTimers).toHaveBeenCalledTimes(1)
    expect(api.fetchTimers).toHaveBeenCalledWith('step-b')
    expect(state.timers.get('step-a')?.[0]).toEqual(timerA)
    expect(state.timers.get('step-b')?.[0]).toEqual(timerB)
    expect(Array.from(state.runningTimers.keys())).toEqual(['timer-a', 'timer-b'])
    expect(state.error).toBe('Delete unavailable')
  })

  it('restores an authoritative paused target when reset fails', async () => {
    const unrelatedRunning = useTimerStore.getState().timers.get('step-a')?.[0]!
    const pausedTarget = makeTimer({ id: 'timer-b', stepId: 'step-b', elapsedSeconds: 45 })
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [unrelatedRunning]],
        ['step-b', [pausedTarget]],
      ]),
      runningTimers: new Map([[unrelatedRunning.id, unrelatedRunning]]),
      runningTimerId: unrelatedRunning.id,
    })
    api.resetTimer.mockRejectedValue(new Error('Reset unavailable'))
    api.fetchRunningTimers.mockResolvedValue({ timers: [unrelatedRunning] })
    api.fetchTimers.mockResolvedValue({ timers: [pausedTarget] })

    await useTimerStore.getState().resetTimerById({ id: pausedTarget.id, stepId: pausedTarget.stepId })

    const state = useTimerStore.getState()
    expect(api.fetchTimers).toHaveBeenCalledWith('step-b')
    expect(state.timers.get('step-b')).toEqual([pausedTarget])
    expect(state.runningTimers.get('timer-a')).toEqual(unrelatedRunning)
    expect(state.runningTimers.has('timer-b')).toBe(false)
    expect(state.error).toBe('Reset unavailable')
  })

  it('restores an authoritative paused target when delete fails', async () => {
    const unrelatedRunning = useTimerStore.getState().timers.get('step-a')?.[0]!
    const pausedTarget = makeTimer({ id: 'timer-b', stepId: 'step-b', elapsedSeconds: 45 })
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [unrelatedRunning]],
        ['step-b', [pausedTarget]],
      ]),
      runningTimers: new Map([[unrelatedRunning.id, unrelatedRunning]]),
      runningTimerId: unrelatedRunning.id,
    })
    api.deleteTimer.mockRejectedValue(new Error('Delete unavailable'))
    api.fetchRunningTimers.mockResolvedValue({ timers: [unrelatedRunning] })
    api.fetchTimers.mockResolvedValue({ timers: [pausedTarget] })

    await useTimerStore.getState().removeTimer({ id: pausedTarget.id, stepId: pausedTarget.stepId })

    const state = useTimerStore.getState()
    expect(api.fetchTimers).toHaveBeenCalledWith('step-b')
    expect(state.timers.get('step-b')).toEqual([pausedTarget])
    expect(state.runningTimers.get('timer-a')).toEqual(unrelatedRunning)
    expect(state.error).toBe('Delete unavailable')
  })

  it('reconciles disappeared running Timers to paused records and removes deleted records', async () => {
    const loadedRunning = useTimerStore.getState().timers.get('step-a')?.[0]!
    const discoveredRunning = makeTimer({
      id: 'timer-b',
      stepId: 'step-b',
      isRunning: true,
      startedAt: '2025-01-01T00:00:05.000Z',
      elapsedSeconds: 12,
      projectTitle: 'Private Project',
      stepContent: 'Unloaded Step',
    })
    const deletedRunning = makeTimer({
      id: 'timer-c',
      stepId: 'step-c',
      isRunning: true,
      startedAt: '2025-01-01T00:00:06.000Z',
    })
    const loadedPaused = { ...loadedRunning, isRunning: false, startedAt: null, elapsedSeconds: 40 }
    const discoveredPaused = { ...discoveredRunning, isRunning: false, startedAt: null, elapsedSeconds: 20 }
    useTimerStore.setState({
      timers: new Map([
        ['step-a', [loadedRunning]],
        ['step-c', [deletedRunning]],
      ]),
      runningTimers: new Map([
        [loadedRunning.id, loadedRunning],
        [discoveredRunning.id, discoveredRunning],
        [deletedRunning.id, deletedRunning],
      ]),
      runningTimerId: discoveredRunning.id,
    })
    api.fetchRunningTimers.mockResolvedValue({ timers: [] })
    api.fetchTimers.mockImplementation(async (stepId: string) => {
      if (stepId === 'step-a') return { timers: [loadedPaused] }
      if (stepId === 'step-b') return { timers: [discoveredPaused] }
      return { timers: [] }
    })

    await useTimerStore.getState().loadRunningTimers()

    const state = useTimerStore.getState()
    expect(api.fetchTimers.mock.calls.map(([stepId]) => stepId)).toEqual(['step-a', 'step-b', 'step-c'])
    expect(state.timers.get('step-a')).toEqual([loadedPaused])
    expect(state.timers.get('step-b')).toEqual([discoveredPaused])
    expect(state.timers.get('step-c')).toEqual([])
    expect(state.runningTimers.size).toBe(0)
    expect(state.runningTimerId).toBeNull()
  })
})
