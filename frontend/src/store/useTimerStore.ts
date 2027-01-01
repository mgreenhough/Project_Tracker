import { create } from 'zustand'
import type { Timer, TimerIdentity } from '../types'
import {
  fetchTimers,
  fetchRunningTimers,
  createTimer,
  updateTimer,
  deleteTimer,
  startTimer,
  stopTimer,
  resetTimer,
  fetchProjectTotalTime,
} from '../api'

interface TimerStoreState {
  timers: Map<string, Timer[]> // keyed by stepId
  runningTimers: Map<string, Timer> // canonical running collection, keyed by Timer ID
  runningTimerId: string | null // compatibility for existing single-Timer consumers
  projectTotals: Map<string, number> // keyed by projectId
  isLoading: boolean
  error: string | null
}

interface TimerStoreActions {
  // Timer CRUD
  loadTimers: (stepId: string) => Promise<void>
  loadRunningTimers: () => Promise<void>
  addTimer: (stepId: string, projectId: string, description?: string) => Promise<Timer | undefined>
  updateTimerById: (id: string, stepId: string, updates: { description?: string; checkInDisabled?: boolean; elapsedSeconds?: number }) => Promise<boolean>
  removeTimer: (identity: TimerIdentity) => Promise<void>

  // Timer controls
  startTimerById: (identity: TimerIdentity) => Promise<void>
  stopTimerById: (identity: TimerIdentity, options?: { keepalive?: boolean }) => Promise<void>
  resetTimerById: (identity: TimerIdentity) => Promise<void>

  // Project totals
  loadProjectTotal: (projectId: string) => Promise<void>
  getProjectTotal: (projectId: string) => number

  // Utility
  getTimerDisplayTime: (id: string, stepId: string) => string
  getRunningTimerId: () => string | null
  clearRunningTimers: () => void
  setError: (error: string | null) => void
}

type TimerStore = TimerStoreState & TimerStoreActions

// Helper to format seconds as HH:MM:SS
function formatTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

export function stopActiveTimerSegment(timer: Timer, timestamp = Date.now()): Timer {
  const additionalSeconds = timer.isRunning && timer.startedAt
    ? Math.max(0, Math.floor((timestamp - new Date(timer.startedAt).getTime()) / 1000))
    : 0
  return {
    ...timer,
    isRunning: false,
    startedAt: null,
    elapsedSeconds: timer.elapsedSeconds + additionalSeconds,
  }
}

function preserveTimerContext(timer: Timer, previous?: Timer): Timer {
  const projectTitle = timer.projectTitle ?? previous?.projectTitle
  const stepContent = timer.stepContent ?? previous?.stepContent
  if (projectTitle === timer.projectTitle && stepContent === timer.stepContent) return timer
  return { ...timer, projectTitle, stepContent }
}

function withLegacyRunningTimer(runningTimers: Map<string, Timer>, preferredId?: string | null) {
  const runningTimerId = preferredId && runningTimers.has(preferredId)
    ? preferredId
    : runningTimers.keys().next().value ?? null
  return { runningTimers, runningTimerId }
}

export const useTimerStore = create<TimerStore>()((set, get) => {
  const reconcileRunningSnapshot = (
    snapshot: Timer[],
    stepSnapshots: Map<string, Timer[]> = new Map()
  ) => {
    const discoveredTimers = snapshot.filter((timer) => timer.isRunning)

    set((state) => {
      const timers = new Map(state.timers)
      for (const [stepId, stepSnapshot] of stepSnapshots) {
        const previousTimers = timers.get(stepId) || []
        timers.set(stepId, stepSnapshot.map((timer) => preserveTimerContext(
          timer,
          previousTimers.find((candidate) => candidate.id === timer.id)
            ?? state.runningTimers.get(timer.id)
        )))
      }

      const runningTimers = new Map<string, Timer>()
      for (const discoveredTimer of discoveredTimers) {
        const stepTimers = timers.get(discoveredTimer.stepId) || []
        const previousTimer = stepTimers.find((timer) => timer.id === discoveredTimer.id)
          ?? state.runningTimers.get(discoveredTimer.id)
        const timerWithContext = preserveTimerContext(discoveredTimer, previousTimer)
        const existingIndex = stepTimers.findIndex((timer) => timer.id === discoveredTimer.id)
        if (existingIndex === -1) {
          timers.set(discoveredTimer.stepId, [...stepTimers, timerWithContext])
        } else {
          timers.set(
            discoveredTimer.stepId,
            stepTimers.map((timer) => timer.id === discoveredTimer.id ? timerWithContext : timer)
          )
        }
        runningTimers.set(discoveredTimer.id, timerWithContext)
      }

      return {
        timers,
        ...withLegacyRunningTimer(runningTimers, state.runningTimerId),
        isLoading: false,
      }
    })
  }

  const refreshAuthoritativeTimers = async (targetStepId?: string) => {
    const previousRunningTimers = Array.from(get().runningTimers.values())
    const data = await fetchRunningTimers()
    const runningIds = new Set(data.timers.map((timer) => timer.id))
    const stepIds = new Set(
      previousRunningTimers
        .filter((timer) => !runningIds.has(timer.id))
        .map((timer) => timer.stepId)
    )
    if (targetStepId) stepIds.add(targetStepId)

    const stepEntries = await Promise.all(Array.from(stepIds, async (stepId) => {
      const stepData = await fetchTimers(stepId)
      return [stepId, stepData.timers] as const
    }))
    reconcileRunningSnapshot(data.timers, new Map(stepEntries))
  }

  const recoverTimerMutation = async (
    error: unknown,
    fallback: string,
    identity: TimerIdentity
  ) => {
    const message = getErrorMessage(error, fallback)
    try {
      await refreshAuthoritativeTimers(identity.stepId)
      set({ error: message, isLoading: false })
    } catch (refreshError: unknown) {
      set({
        error: `${message}; failed to refresh Timer state: ${getErrorMessage(refreshError, 'Unknown refresh error')}`,
        isLoading: false,
      })
    }
  }

  const reconcileReturnedTimers = (
    changedTimers: Timer[],
    preferredRunningTimerId?: string
  ) => {
    set((state) => {
      const timers = new Map(state.timers)
      const runningTimers = new Map(state.runningTimers)
      for (const changedTimer of changedTimers) {
        const stepTimers = timers.get(changedTimer.stepId)
        const previousTimer = stepTimers?.find((timer) => timer.id === changedTimer.id)
          ?? runningTimers.get(changedTimer.id)
        const timerWithContext = preserveTimerContext(changedTimer, previousTimer)
        if (stepTimers) {
          const exists = stepTimers.some((timer) => timer.id === changedTimer.id)
          timers.set(
            changedTimer.stepId,
            exists
              ? stepTimers.map((timer) => timer.id === changedTimer.id ? timerWithContext : timer)
              : [...stepTimers, timerWithContext]
          )
        } else {
          timers.set(changedTimer.stepId, [timerWithContext])
        }
        if (timerWithContext.isRunning) runningTimers.set(timerWithContext.id, timerWithContext)
        else runningTimers.delete(timerWithContext.id)
      }
      return {
        timers,
        ...withLegacyRunningTimer(runningTimers, preferredRunningTimerId ?? state.runningTimerId),
      }
    })
  }

  return {
  timers: new Map(),
  runningTimers: new Map(),
  runningTimerId: null,
  projectTotals: new Map(),
  isLoading: false,
  error: null,

  loadTimers: async (stepId: string) => {
    set({ isLoading: true, error: null })
    try {
      const data = await fetchTimers(stepId)
      const fetchedTimers = data.timers

      set((state) => {
        const newTimers = new Map(state.timers)
        const previousTimers = newTimers.get(stepId) || []
        const timers = fetchedTimers.map((timer) => preserveTimerContext(
          timer,
          previousTimers.find((candidate) => candidate.id === timer.id) ?? state.runningTimers.get(timer.id)
        ))
        newTimers.set(stepId, timers)

        const runningTimers = new Map(state.runningTimers)
        for (const runningTimer of runningTimers.values()) {
          if (runningTimer.stepId === stepId) runningTimers.delete(runningTimer.id)
        }
        for (const timer of timers) {
          if (timer.isRunning) runningTimers.set(timer.id, timer)
        }

        return {
          timers: newTimers,
          isLoading: false,
          ...withLegacyRunningTimer(runningTimers, state.runningTimerId),
        }
      })
    } catch (err: unknown) {
      set({ error: getErrorMessage(err, 'Failed to load timers'), isLoading: false })
    }
  },

  loadRunningTimers: async () => {
    set({ isLoading: true, error: null })
    try {
      await refreshAuthoritativeTimers()
    } catch (err: unknown) {
      set({ error: getErrorMessage(err, 'Failed to load running timers'), isLoading: false })
    }
  },

  addTimer: async (stepId: string, projectId: string, description: string = '') => {
    const tempId = crypto.randomUUID()
    const now = new Date().toISOString()

    const newTimer: Timer = {
      id: tempId,
      stepId,
      projectId,
      description,
      elapsedSeconds: 0,
      isRunning: false,
      startedAt: null,
      checkInDisabled: false,
      createdAt: now,
      updatedAt: now,
    }

    set((state) => {
      const newTimers = new Map(state.timers)
      const stepTimers = newTimers.get(stepId) || []
      newTimers.set(stepId, [...stepTimers, newTimer])
      return { timers: newTimers }
    })

    try {
      const data = await createTimer(stepId, projectId, description)
      const createdTimer = data.timer as Timer

      set((state) => {
        const newTimers = new Map(state.timers)
        const stepTimers = newTimers.get(stepId) || []
        newTimers.set(
          stepId,
          stepTimers.map((t) => (t.id === tempId ? createdTimer : t))
        )
        return { timers: newTimers }
      })

      return createdTimer
    } catch (err: unknown) {
      set({ error: getErrorMessage(err, 'Failed to create timer') })
      // Remove temp timer on error
      set((state) => {
        const newTimers = new Map(state.timers)
        const stepTimers = newTimers.get(stepId) || []
        newTimers.set(stepId, stepTimers.filter((t) => t.id !== tempId))
        return { timers: newTimers }
      })
    }
  },

  updateTimerById: async (id: string, stepId: string, updates: { description?: string; checkInDisabled?: boolean; elapsedSeconds?: number }) => {
    set((state) => {
      const newTimers = new Map(state.timers)
      const stepTimers = newTimers.get(stepId) || []
      newTimers.set(
        stepId,
        stepTimers.map((t) => (t.id === id ? { ...t, ...updates } : t))
      )
      const runningTimer = state.runningTimers.get(id)
      if (!runningTimer) return { timers: newTimers }
      const runningTimers = new Map(state.runningTimers)
      runningTimers.set(id, { ...runningTimer, ...updates })
      return { timers: newTimers, runningTimers }
    })

    try {
      await updateTimer(id, updates)
      return true
    } catch (err: unknown) {
      await recoverTimerMutation(err, 'Failed to update timer', { id, stepId })
      return false
    }
  },

  removeTimer: async ({ id, stepId }: TimerIdentity) => {
    const timer = get().timers.get(stepId)?.find((candidate) => candidate.id === id)
    const projectId = timer?.projectId

    set((state) => {
      const timers = new Map(state.timers)
      timers.set(stepId, (timers.get(stepId) || []).filter((candidate) => candidate.id !== id))
      const runningTimers = new Map(state.runningTimers)
      runningTimers.delete(id)
      return { timers, ...withLegacyRunningTimer(runningTimers, state.runningTimerId), error: null }
    })

    try {
      await deleteTimer(id)
      if (projectId) get().loadProjectTotal(projectId)
    } catch (err: unknown) {
      await recoverTimerMutation(err, 'Failed to delete timer', { id, stepId })
    }
  },

  startTimerById: async ({ id, stepId }: TimerIdentity) => {
    const now = new Date().toISOString()
    set((state) => {
      const timer = state.timers.get(stepId)?.find((candidate) => candidate.id === id)
      if (!timer) return { error: null }

      const runningTimers = new Map(state.runningTimers)
      if (timer.isRunning) {
        runningTimers.set(id, timer)
        return { ...withLegacyRunningTimer(runningTimers, id), error: null }
      }

      const startedTimer = { ...timer, isRunning: true, startedAt: now }
      const timers = new Map(state.timers)
      timers.set(
        stepId,
        (timers.get(stepId) || []).map((candidate) => candidate.id === id ? startedTimer : candidate)
      )
      runningTimers.set(id, startedTimer)
      return { timers, ...withLegacyRunningTimer(runningTimers, id), error: null }
    })

    try {
      const data = await startTimer(id)
      const updatedTimer = data.timers.find((timer) => timer.id === id)
      if (!updatedTimer) {
        throw new Error('Failed to start timer: response did not include the requested Timer')
      }

      reconcileReturnedTimers(data.timers, updatedTimer.isRunning ? id : undefined)

      get().loadProjectTotal(updatedTimer.projectId)
    } catch (err: unknown) {
      await recoverTimerMutation(err, 'Failed to start timer', { id, stepId })
    }
  },

  stopTimerById: async ({ id, stepId }: TimerIdentity, options?: { keepalive?: boolean }) => {
    set((state) => {
      const timers = new Map(state.timers)
      const stepTimers = timers.get(stepId) || []
      const timer = stepTimers.find((candidate) => candidate.id === id)
        ?? state.runningTimers.get(id)

      if (timer?.isRunning) {
        const stoppedTimer = stopActiveTimerSegment(timer)
        timers.set(
          stepId,
          stepTimers.some((candidate) => candidate.id === id)
            ? stepTimers.map((candidate) => candidate.id === id ? stoppedTimer : candidate)
            : [...stepTimers, stoppedTimer]
        )
      }

      const runningTimers = new Map(state.runningTimers)
      runningTimers.delete(id)
      return {
        timers,
        ...withLegacyRunningTimer(runningTimers, state.runningTimerId),
        error: null,
      }
    })

    try {
      const data = options?.keepalive
        ? await stopTimer(id, { keepalive: true })
        : await stopTimer(id)
      const updatedTimer = data.timer as Timer

      reconcileReturnedTimers([updatedTimer])

      get().loadProjectTotal(updatedTimer.projectId)
    } catch (err: unknown) {
      await recoverTimerMutation(err, 'Failed to stop timer', { id, stepId })
    }
  },

  resetTimerById: async ({ id, stepId }: TimerIdentity) => {
    const timer = get().timers.get(stepId)?.find((candidate) => candidate.id === id)
    const projectId = timer?.projectId

    set((state) => {
      const timers = new Map(state.timers)
      timers.set(
        stepId,
        (timers.get(stepId) || []).map((candidate) =>
          candidate.id === id
            ? { ...candidate, elapsedSeconds: 0, isRunning: false, startedAt: null }
            : candidate
        )
      )
      const runningTimers = new Map(state.runningTimers)
      runningTimers.delete(id)
      return { timers, ...withLegacyRunningTimer(runningTimers, state.runningTimerId), error: null }
    })

    try {
      const data = await resetTimer(id)
      const updatedTimer = data.timer as Timer

      reconcileReturnedTimers([updatedTimer])

      if (projectId) get().loadProjectTotal(projectId)
    } catch (err: unknown) {
      await recoverTimerMutation(err, 'Failed to reset timer', { id, stepId })
    }
  },

  loadProjectTotal: async (projectId: string) => {
    try {
      const data = await fetchProjectTotalTime(projectId)
      set((state) => {
        const newTotals = new Map(state.projectTotals)
        newTotals.set(projectId, data.totalSeconds)
        return { projectTotals: newTotals }
      })
    } catch (err: any) {
      console.error('Failed to load project total:', err)
    }
  },

  getProjectTotal: (projectId: string) => {
    return get().projectTotals.get(projectId) || 0
  },

  getTimerDisplayTime: (id: string, stepId: string) => {
    const state = get()
    const timer = state.runningTimers.get(id)
      ?? state.timers.get(stepId)?.find((candidate) => candidate.id === id)
    if (!timer) return '00:00:00'

    let totalSeconds = timer.elapsedSeconds
    if (timer.isRunning && timer.startedAt) {
      totalSeconds += Math.floor((Date.now() - new Date(timer.startedAt).getTime()) / 1000)
    }

    return formatTime(totalSeconds)
  },

  getRunningTimerId: () => {
    return get().runningTimerId
  },

  clearRunningTimers: () => set({
    runningTimers: new Map(),
    runningTimerId: null,
    isLoading: false,
    error: null,
  }),

  setError: (error: string | null) => set({ error }),
  }
})