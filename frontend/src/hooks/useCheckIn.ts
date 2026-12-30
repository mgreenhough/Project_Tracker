import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { checkInManager } from './checkInManager'
import { useTimerStore } from '../store/useTimerStore'
import type { Timer } from '../types'

export function useCheckIn(options: { manageTimers?: boolean } = {}) {
  const { manageTimers = true } = options
  const timers = useTimerStore((state) => state.timers)
  const runningTimers = useTimerStore((state) => state.runningTimers)
  const runningTimerId = useTimerStore((state) => state.runningTimerId)
  const managedRunningTimers = useMemo(() => {
    if (runningTimers.size > 0) return Array.from(runningTimers.values())
    if (!runningTimerId) return []
    const loadedRunningTimers: Timer[] = []
    for (const stepTimers of timers.values()) {
      for (const timer of stepTimers) {
        if (timer.isRunning) loadedRunningTimers.push(timer)
      }
    }
    return loadedRunningTimers
  }, [runningTimers, runningTimerId, timers])

  const checkInState = useSyncExternalStore(
    checkInManager.subscribe,
    checkInManager.getSnapshot,
    checkInManager.getSnapshot
  )

  useEffect(() => {
    if (!manageTimers) return
    checkInManager.setRunningTimers(
      managedRunningTimers,
      Array.from(timers.values()).flat()
    )
  }, [manageTimers, managedRunningTimers, timers])

  useEffect(() => {
    if (!manageTimers) return

    const handlePageHide = () => checkInManager.pauseOnPageHide()
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      checkInManager.cleanup()
    }
  }, [manageTimers])

  const pendingCheckIn = checkInState.pendingCheckIns[0] ?? null
  const seconds = pendingCheckIn?.awaySeconds ?? 0
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  const formattedAwayTime = minutes > 0
    ? `${minutes}m ${remainingSeconds}s`
    : `${remainingSeconds}s`

  return {
    preferences: checkInState.preferences,
    savePreferences: checkInManager.savePreferences,
    isCheckInPending: checkInState.isCheckInPending,
    pendingCheckIn,
    pendingCheckIns: checkInState.pendingCheckIns,
    awaySeconds: seconds,
    formattedAwayTime,
    resumeTimer: checkInManager.resumeTimer,
    skipCheckIn: checkInManager.skipCheckIn,
    requestNotificationPermission: checkInManager.requestNotificationPermission,
  }
}
