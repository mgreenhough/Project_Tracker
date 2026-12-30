import { useTimerStore } from '../store/useTimerStore'

const CHECK_IN_KEY = 'timer-check-in-preferences'
const GRACE_PERIOD_MS = 2 * 60 * 1000
const NOTIFICATION_TAG = 'timer-check-in'
const CONTINUE_TIMER_MESSAGE = 'timer-check-in-continue'

export interface CheckInPreferences {
  enabled: boolean
  intervalMinutes: number
  includeAwayTime: boolean
}

export interface CheckInSnapshot {
  preferences: CheckInPreferences
  isCheckInPending: boolean
  awaySeconds: number
  lastCheckInAt: number | null
}

interface RunningTimer {
  id: string
  stepId: string
  checkInDisabled: boolean
  isRunning: boolean
}

const defaultPreferences: CheckInPreferences = {
  enabled: true,
  intervalMinutes: 30,
  includeAwayTime: false,
}

class CheckInManager {
  private readonly listeners = new Set<() => void>()
  private snapshot: CheckInSnapshot
  private runningTimer: RunningTimer | null = null
  private checkInTimeout: ReturnType<typeof setTimeout> | null = null
  private gracePeriodTimeout: ReturnType<typeof setTimeout> | null = null
  private awayInterval: ReturnType<typeof setInterval> | null = null
  private notification: Notification | null = null
  private notificationRegistration: ServiceWorkerRegistration | null = null
  private serviceWorkerMessageHandler: ((event: MessageEvent) => void) | null = null

  constructor() {
    const stored = localStorage.getItem(CHECK_IN_KEY)
    const preferences = stored
      ? { ...defaultPreferences, ...JSON.parse(stored) as Partial<CheckInPreferences> }
      : defaultPreferences
    this.snapshot = {
      preferences,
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
      if (this.snapshot.isCheckInPending) return
      if (this.runningTimer?.isRunning) {
        this.scheduleNextCheckIn()
      } else {
        this.clearCheckInTimeouts()
        this.dismissNotification()
      }
    }
  }

  setRunningTimer = (timer: RunningTimer | null) => {
    if (!timer) {
      this.clearCheckInTimeouts()
      if (this.snapshot.isCheckInPending && this.runningTimer) {
        this.runningTimer = { ...this.runningTimer, isRunning: false }
      } else {
        this.dismissNotification()
        this.runningTimer = null
        this.clearAwayInterval()
      }
      return
    }

    const previous = this.runningTimer
    this.runningTimer = timer
    if (!previous || previous.id !== timer.id) {
      this.clearCheckInTimeouts()
      this.clearAwayInterval()
      this.dismissNotification()
      this.setCheckInState(false, 0, null)
      this.listenForNotificationActions()
      this.requestNotificationPermission()
      this.scheduleNextCheckIn()
      return
    }

    if (previous.checkInDisabled !== timer.checkInDisabled || !previous.isRunning) {
      if (timer.checkInDisabled || !timer.isRunning || !this.snapshot.preferences.enabled) {
        this.clearCheckInTimeouts()
        this.dismissNotification()
      } else {
        this.scheduleNextCheckIn()
      }
    }
  }

  requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission()
    }
  }

  resumeTimer = async () => {
    const timer = this.runningTimer
    if (!timer || !this.snapshot.isCheckInPending) return

    const currentTimer = useTimerStore.getState().timers
      .get(timer.stepId)
      ?.find((candidate) => candidate.id === timer.id)
    if (!currentTimer) return

    const awaySeconds = this.snapshot.awaySeconds
    this.clearAwayInterval()
    this.setCheckInState(false, 0, null)
    this.runningTimer = { ...timer, isRunning: false }

    if (this.snapshot.preferences.includeAwayTime && awaySeconds > 0) {
      const updated = await useTimerStore.getState().updateTimerById(timer.id, timer.stepId, {
        elapsedSeconds: currentTimer.elapsedSeconds + awaySeconds,
      })
      if (!updated) return
    }

    await useTimerStore.getState().startTimerById({ id: timer.id, stepId: timer.stepId })
  }

  skipCheckIn = () => {
    this.clearCheckInTimeouts()
    this.clearAwayInterval()
    this.dismissNotification()
    this.runningTimer = null
    this.setCheckInState(false, 0, null)
  }

  pauseOnPageHide = () => {
    const runningTimers = Array.from(useTimerStore.getState().runningTimers.values())
      .filter((timer) => timer.isRunning)
    const timer = this.runningTimer
    if (timer?.isRunning) {
      this.clearCheckInTimeouts()
      this.clearAwayInterval()
      this.dismissNotification()
      this.runningTimer = { ...timer, isRunning: false }
      this.setCheckInState(false, 0, null)
    }

    for (const runningTimer of runningTimers) {
      void useTimerStore.getState().stopTimerById(
        { id: runningTimer.id, stepId: runningTimer.stepId },
        { keepalive: true }
      )
    }
  }

  cleanup = () => {
    this.clearCheckInTimeouts()
    this.clearAwayInterval()
    this.dismissNotification()
    if (this.serviceWorkerMessageHandler && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', this.serviceWorkerMessageHandler)
    }
    this.serviceWorkerMessageHandler = null
    this.runningTimer = null
  }

  private scheduleNextCheckIn() {
    this.clearCheckInTimeouts()
    this.dismissNotification()

    const timer = this.runningTimer
    if (!timer?.isRunning || timer.checkInDisabled || !this.snapshot.preferences.enabled) return

    const intervalMs = this.snapshot.preferences.intervalMinutes * 60 * 1000
    this.checkInTimeout = setTimeout(() => {
      this.checkInTimeout = null
      const activeTimer = this.runningTimer
      if (!activeTimer?.isRunning || activeTimer.checkInDisabled || !this.snapshot.preferences.enabled) return

      void this.showNotification()
      this.gracePeriodTimeout = setTimeout(() => {
        this.gracePeriodTimeout = null
        const timerToStop = this.runningTimer
        if (!timerToStop?.isRunning || timerToStop.checkInDisabled || !this.snapshot.preferences.enabled) return

        this.runningTimer = { ...timerToStop, isRunning: false }
        this.setCheckInState(true, 0, Date.now())
        this.startAwayInterval()
        void useTimerStore.getState().stopTimerById({ id: timerToStop.id, stepId: timerToStop.stepId })
      }, GRACE_PERIOD_MS)
    }, intervalMs)
  }

  private async showNotification() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return

    this.dismissNotification()
    const timerId = this.runningTimer?.id
    if (!timerId) return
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
          await registration.showNotification('Continue Timer', options)
          this.notificationRegistration = registration
          return
        }
      } catch {
        // Fall through to the desktop Notification constructor.
      }
    }

    try {
      const notification = new Notification('Continue Timer', options)
      this.notification = notification
      notification.onclick = () => {
        void this.handleNotificationClick(timerId).finally(() => {
          notification.close()
          if (this.notification === notification) this.notification = null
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
    const timer = this.runningTimer
    if (!timer || timer.id !== timerId) return

    if (this.snapshot.isCheckInPending) {
      await this.resumeTimer()
      return
    }

    if (timer.isRunning && this.gracePeriodTimeout) {
      clearTimeout(this.gracePeriodTimeout)
      this.gracePeriodTimeout = null
      this.setCheckInState(false, 0, null)
      this.scheduleNextCheckIn()
    }
  }

  private startAwayInterval() {
    this.clearAwayInterval()
    this.awayInterval = setInterval(() => {
      this.snapshot = {
        ...this.snapshot,
        awaySeconds: this.snapshot.awaySeconds + 1,
      }
      this.emit()
    }, 1000)
  }

  private clearCheckInTimeouts() {
    if (this.checkInTimeout) clearTimeout(this.checkInTimeout)
    if (this.gracePeriodTimeout) clearTimeout(this.gracePeriodTimeout)
    this.checkInTimeout = null
    this.gracePeriodTimeout = null
  }

  private clearAwayInterval() {
    if (this.awayInterval) clearInterval(this.awayInterval)
    this.awayInterval = null
  }

  private dismissNotification() {
    this.notification?.close()
    this.notification = null

    const registration = this.notificationRegistration
    this.notificationRegistration = null
    if (registration) {
      void registration.getNotifications({ tag: NOTIFICATION_TAG })
        .then((notifications) => notifications.forEach((notification) => notification.close()))
        .catch(() => {})
    }
  }

  private setCheckInState(isCheckInPending: boolean, awaySeconds: number, lastCheckInAt: number | null) {
    this.snapshot = {
      ...this.snapshot,
      isCheckInPending,
      awaySeconds,
      lastCheckInAt,
    }
    this.emit()
  }

  private emit() {
    for (const listener of this.listeners) listener()
  }
}

export const checkInManager = new CheckInManager()
