import { useTimerStore } from '../store/useTimerStore'
import type { Timer } from '../types'

const CHECK_IN_KEY = 'timer-check-in-preferences'
const GRACE_PERIOD_MS = 2 * 60 * 1000
const NOTIFICATION_TAG = 'timer-check-in'
const CONTINUE_TIMER_MESSAGE = 'timer-check-in-continue'

export interface CheckInPreferences {
  enabled: boolean
  intervalMinutes: number
  includeAwayTime: boolean
}

export interface PendingCheckIn {
  timer: Timer
  awaySeconds: number
  lastCheckInAt: number
}

export interface CheckInSnapshot {
  preferences: CheckInPreferences
  pendingCheckIns: PendingCheckIn[]
  isCheckInPending: boolean
  awaySeconds: number
  lastCheckInAt: number | null
}

interface PendingState {
  awaySeconds: number
  lastCheckInAt: number
}

interface TimerCheckInState {
  timer: Timer
  checkInTimeout: ReturnType<typeof setTimeout> | null
  gracePeriodTimeout: ReturnType<typeof setTimeout> | null
  awayInterval: ReturnType<typeof setInterval> | null
  pending: PendingState | null
}

const defaultPreferences: CheckInPreferences = {
  enabled: true,
  intervalMinutes: 30,
  includeAwayTime: false,
}

class CheckInManager {
  private readonly listeners = new Set<() => void>()
  private snapshot: CheckInSnapshot
  private readonly timerStates = new Map<string, TimerCheckInState>()
  private pendingOrder: string[] = []
  private notification: Notification | null = null
  private notificationTimerId: string | null = null
  private notificationRegistration: ServiceWorkerRegistration | null = null
  private notificationRegistrationTimerId: string | null = null
  private serviceWorkerMessageHandler: ((event: MessageEvent) => void) | null = null

  constructor() {
    const stored = localStorage.getItem(CHECK_IN_KEY)
    const preferences = stored
      ? { ...defaultPreferences, ...JSON.parse(stored) as Partial<CheckInPreferences> }
      : defaultPreferences
    this.snapshot = {
      preferences,
      pendingCheckIns: [],
      isCheckInPending: false,
      awaySeconds: 0,
      lastCheckInAt: null,
    }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.snapshot

  savePreferences = (updates: Partial<CheckInPreferences>) => {
    const previous = this.snapshot.preferences
    const preferences = { ...previous, ...updates }
    this.snapshot = { ...this.snapshot, preferences }
    localStorage.setItem(CHECK_IN_KEY, JSON.stringify(preferences))
    this.emit()

    if (
      previous.enabled !== preferences.enabled ||
      previous.intervalMinutes !== preferences.intervalMinutes
    ) {
      for (const [timerId, state] of this.timerStates) {
        if (state.pending) continue
        if (state.timer.isRunning && preferences.enabled) {
          this.scheduleNextCheckIn(timerId)
        } else {
          this.clearCheckInTimeouts(state)
          this.dismissNotification(timerId)
        }
      }
    }
  }

  setRunningTimers = (runningTimers: Timer[], knownTimers: Timer[] = runningTimers) => {
    const runningById = new Map(runningTimers.map((timer) => [timer.id, timer]))
    const knownById = new Map(knownTimers.map((timer) => [timer.id, timer]))
    for (const [timerId, timer] of runningById) knownById.set(timerId, timer)
    let pendingChanged = false

    for (const [timerId, timer] of runningById) {
      const existing = this.timerStates.get(timerId)
      if (!existing) {
        this.timerStates.set(timerId, {
          timer,
          checkInTimeout: null,
          gracePeriodTimeout: null,
          awayInterval: null,
          pending: null,
        })
        this.listenForNotificationActions()
        this.requestNotificationPermission()
        this.scheduleNextCheckIn(timerId)
        continue
      }

      const previous = existing.timer
      existing.timer = timer
      if (existing.pending) {
        this.clearPending(timerId)
        pendingChanged = true
        this.scheduleNextCheckIn(timerId)
      } else if (!previous.isRunning) {
        this.scheduleNextCheckIn(timerId)
      } else if (previous.checkInDisabled !== timer.checkInDisabled) {
        if (timer.checkInDisabled || !this.snapshot.preferences.enabled) {
          this.clearCheckInTimeouts(existing)
          this.dismissNotification(timerId)
        } else {
          this.scheduleNextCheckIn(timerId)
        }
      }
    }

    for (const [timerId, state] of this.timerStates) {
      if (runningById.has(timerId)) continue
      const knownTimer = knownById.get(timerId)

      if (state.pending && knownTimer && !knownTimer.isRunning) {
        const wasReset = knownTimer.elapsedSeconds === 0 && state.timer.elapsedSeconds > 0
        if (!wasReset) {
          state.timer = {
            ...state.timer,
            ...knownTimer,
            projectTitle: knownTimer.projectTitle ?? state.timer.projectTitle,
            stepContent: knownTimer.stepContent ?? state.timer.stepContent,
          }
          continue
        }
      }

      if (state.pending) pendingChanged = true
      this.removeTimerState(timerId)
    }

    if (pendingChanged) this.publishPendingState()
  }

  requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission()
    }
  }

  resumeTimer = async (timerId: string = this.pendingOrder[0]) => {
    if (!timerId) return
    const state = this.timerStates.get(timerId)
    const pending = state?.pending
    if (!state || !pending) return

    const currentTimer = this.findStoredTimer(timerId, state.timer.stepId)
    if (!currentTimer) return

    const awaySeconds = pending.awaySeconds
    this.clearPending(timerId)
    this.publishPendingState()

    if (this.snapshot.preferences.includeAwayTime && awaySeconds > 0) {
      const updated = await useTimerStore.getState().updateTimerById(timerId, state.timer.stepId, {
        elapsedSeconds: currentTimer.elapsedSeconds + awaySeconds,
      })
      if (!updated) return
    }

    await useTimerStore.getState().startTimerById({ id: timerId, stepId: state.timer.stepId })
  }

  skipCheckIn = (timerId: string = this.pendingOrder[0]) => {
    if (!timerId || !this.timerStates.get(timerId)?.pending) return
    this.clearPending(timerId)
    if (!this.timerStates.get(timerId)?.timer.isRunning) this.timerStates.delete(timerId)
    this.publishPendingState()
  }

  pauseOnPageHide = () => {
    const store = useTimerStore.getState()
    const runningTimerId = store.runningTimerId
    const timer = runningTimerId
      ? store.runningTimers.get(runningTimerId)
        ?? store.timers.get(store.runningTimers.get(runningTimerId)?.stepId ?? '')
          ?.find((candidate) => candidate.id === runningTimerId)
        ?? Array.from(store.timers.values()).flat().find((candidate) => candidate.id === runningTimerId)
      : null
    if (!timer?.isRunning) return

    const state = this.timerStates.get(timer.id)
    if (state && !state.pending) {
      this.clearCheckInTimeouts(state)
      this.clearAwayInterval(state)
      this.dismissNotification(timer.id)
      state.timer = { ...timer, isRunning: false }
    }
    void useTimerStore.getState().stopTimerById(
      { id: timer.id, stepId: timer.stepId },
      { keepalive: true }
    )
  }

  cleanup = () => {
    for (const [timerId, state] of this.timerStates) {
      this.clearCheckInTimeouts(state)
      this.clearAwayInterval(state)
      this.dismissNotification(timerId)
    }
    this.dismissNotification()
    if (this.serviceWorkerMessageHandler && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', this.serviceWorkerMessageHandler)
    }
    this.serviceWorkerMessageHandler = null
    this.timerStates.clear()
    this.pendingOrder = []
    this.publishPendingState()
  }

  private scheduleNextCheckIn(timerId: string) {
    const state = this.timerStates.get(timerId)
    if (!state) return
    this.clearCheckInTimeouts(state)
    this.dismissNotification(timerId)

    if (!state.timer.isRunning || state.timer.checkInDisabled || !this.snapshot.preferences.enabled) return

    const intervalMs = this.snapshot.preferences.intervalMinutes * 60 * 1000
    state.checkInTimeout = setTimeout(() => {
      state.checkInTimeout = null
      if (this.timerStates.get(timerId) !== state) return
      if (!state.timer.isRunning || state.timer.checkInDisabled || !this.snapshot.preferences.enabled) return

      state.gracePeriodTimeout = setTimeout(() => {
        state.gracePeriodTimeout = null
        if (this.timerStates.get(timerId) !== state) return
        if (!state.timer.isRunning || state.timer.checkInDisabled || !this.snapshot.preferences.enabled) return

        const additionalSeconds = state.timer.startedAt
          ? Math.max(0, Math.floor((Date.now() - new Date(state.timer.startedAt).getTime()) / 1000))
          : 0
        state.timer = {
          ...state.timer,
          elapsedSeconds: state.timer.elapsedSeconds + additionalSeconds,
          isRunning: false,
          startedAt: null,
        }
        state.pending = { awaySeconds: 0, lastCheckInAt: Date.now() }
        this.pendingOrder.push(timerId)
        this.publishPendingState()
        this.startAwayInterval(timerId)
        void useTimerStore.getState().stopTimerById({ id: timerId, stepId: state.timer.stepId })
      }, GRACE_PERIOD_MS)
      void this.showNotification(timerId)
    }, intervalMs)
  }

  private async showNotification(timerId: string) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return

    this.dismissNotification(timerId)
    const state = this.timerStates.get(timerId)
    if (!state?.gracePeriodTimeout) return
    const options = {
      body: `Still working on this task? Select Continue Timer to keep the existing Timer running. It will pause in 2 minutes if you don't respond.`,
      icon: '/favicon.svg',
      requireInteraction: true,
      tag: NOTIFICATION_TAG,
      data: { timerId },
      actions: [{ action: 'continue', title: 'Continue Timer', icon: '/favicon.svg' }],
    } as NotificationOptions & { actions: Array<{ action: string; title: string; icon?: string }> }

    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.getRegistration()
        if (registration) {
          if (this.timerStates.get(timerId) !== state || !state.gracePeriodTimeout) return
          await registration.showNotification('Continue Timer', options)
          this.notificationRegistration = registration
          this.notificationRegistrationTimerId = timerId
          return
        }
      } catch {
        // Fall through to the desktop Notification constructor.
      }
    }

    try {
      if (this.timerStates.get(timerId) !== state || !state.gracePeriodTimeout) return
      const notification = new Notification('Continue Timer', options)
      this.notification = notification
      this.notificationTimerId = timerId
      notification.onclick = () => {
        void this.handleNotificationClick(timerId).finally(() => {
          notification.close()
          if (this.notification === notification) {
            this.notification = null
            this.notificationTimerId = null
          }
        })
      }
    } catch {
      // The in-app Check-in remains available when browser notifications fail.
    }
  }

  private listenForNotificationActions() {
    if (this.serviceWorkerMessageHandler || !('serviceWorker' in navigator)) return

    this.serviceWorkerMessageHandler = (event: MessageEvent) => {
      const data = event.data as { type?: unknown; timerId?: unknown } | null
      if (data?.type === CONTINUE_TIMER_MESSAGE && typeof data.timerId === 'string') {
        void this.handleNotificationClick(data.timerId)
      }
    }
    navigator.serviceWorker.addEventListener('message', this.serviceWorkerMessageHandler)
  }

  private async handleNotificationClick(timerId: string) {
    const state = this.timerStates.get(timerId)
    if (!state) return

    if (state.pending) {
      await this.resumeTimer(timerId)
      return
    }

    if (state.timer.isRunning && state.gracePeriodTimeout) {
      clearTimeout(state.gracePeriodTimeout)
      state.gracePeriodTimeout = null
      this.dismissNotification(timerId)
      this.scheduleNextCheckIn(timerId)
    }
  }

  private startAwayInterval(timerId: string) {
    const state = this.timerStates.get(timerId)
    if (!state) return
    this.clearAwayInterval(state)
    state.awayInterval = setInterval(() => {
      if (this.timerStates.get(timerId) !== state || !state.pending) return
      state.pending.awaySeconds += 1
      this.publishPendingState()
    }, 1000)
  }

  private clearPending(timerId: string) {
    const state = this.timerStates.get(timerId)
    if (!state) return
    this.clearCheckInTimeouts(state)
    this.clearAwayInterval(state)
    this.dismissNotification(timerId)
    state.pending = null
    this.pendingOrder = this.pendingOrder.filter((id) => id !== timerId)
  }

  private removeTimerState(timerId: string) {
    const state = this.timerStates.get(timerId)
    if (!state) return
    this.clearPending(timerId)
    this.timerStates.delete(timerId)
  }

  private clearCheckInTimeouts(state: TimerCheckInState) {
    if (state.checkInTimeout) clearTimeout(state.checkInTimeout)
    if (state.gracePeriodTimeout) clearTimeout(state.gracePeriodTimeout)
    state.checkInTimeout = null
    state.gracePeriodTimeout = null
  }

  private clearAwayInterval(state: TimerCheckInState) {
    if (state.awayInterval) clearInterval(state.awayInterval)
    state.awayInterval = null
  }

  private dismissNotification(timerId?: string) {
    if (
      timerId &&
      this.notificationTimerId !== timerId &&
      this.notificationRegistrationTimerId !== timerId
    ) return

    if (!timerId || this.notificationTimerId === timerId) {
      this.notification?.close()
      this.notification = null
      this.notificationTimerId = null
    }

    if (!timerId || this.notificationRegistrationTimerId === timerId) {
      const registration = this.notificationRegistration
      this.notificationRegistration = null
      this.notificationRegistrationTimerId = null
      if (registration) {
        void registration.getNotifications({ tag: NOTIFICATION_TAG })
          .then((notifications) => notifications.forEach((notification) => notification.close()))
          .catch(() => {})
      }
    }
  }

  private findStoredTimer(timerId: string, stepId: string) {
    const store = useTimerStore.getState()
    return store.timers.get(stepId)?.find((candidate) => candidate.id === timerId)
      ?? store.runningTimers.get(timerId)
      ?? Array.from(store.timers.values()).flat().find((candidate) => candidate.id === timerId)
      ?? null
  }

  private publishPendingState() {
    const pendingCheckIns = this.pendingOrder.flatMap((timerId) => {
      const state = this.timerStates.get(timerId)
      if (!state?.pending) return []
      return [{
        timer: state.timer,
        awaySeconds: state.pending.awaySeconds,
        lastCheckInAt: state.pending.lastCheckInAt,
      }]
    })
    const active = pendingCheckIns[0]
    this.snapshot = {
      ...this.snapshot,
      pendingCheckIns,
      isCheckInPending: pendingCheckIns.length > 0,
      awaySeconds: active?.awaySeconds ?? 0,
      lastCheckInAt: active?.lastCheckInAt ?? null,
    }
    this.emit()
  }

  private emit() {
    for (const listener of this.listeners) listener()
  }
}

export const checkInManager = new CheckInManager()
