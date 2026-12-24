import { useEffect, useSyncExternalStore } from 'react'
import { checkInManager } from './checkInManager'
import { useTimerStore } from '../store/useTimerStore'

export function useCheckIn(options: { manageTimers?: boolean } = {}) {
  const { manageTimers = true } = options
  const runningTimerId = useTimerStore((state) => state.runningTimerId)
  const runningTimer = useTimerStore((state) => {
    if (!runningTimerId) return null
    for (const timers of state.timers.values()) {
      const timer = timers.find((candidate) => candidate.id === runningTimerId)
      if (timer) return timer
    }
    return null
  })

  const checkInState = useSyncExternalStore(
    checkInManager.subscribe,
    checkInManager.getSnapshot,
    checkInManager.getSnapshot
  )

  useEffect(() => {
    if (!manageTimers) return
    checkInManager.setRunningTimer(runningTimer)
  }, [
    manageTimers,
    runningTimer?.id,
    runningTimer?.stepId,
    runningTimer?.isRunning,
    runningTimer?.checkInDisabled,
  ])

  useEffect(() => {
    if (!manageTimers) return

    const handlePageHide = () => checkInManager.pauseOnPageHide()
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      window.removeEventListener('pagehide', handlePageHide)
      checkInManager.cleanup()
    }
  }, [manageTimers])

  const seconds = checkInState.awaySeconds
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  const formattedAwayTime = minutes > 0
    ? `${minutes}m ${remainingSeconds}s`
    : `${remainingSeconds}s`

  return {
    preferences: checkInState.preferences,
    savePreferences: checkInManager.savePreferences,
    isCheckInPending: checkInState.isCheckInPending,
    awaySeconds: checkInState.awaySeconds,
    formattedAwayTime,
    resumeTimer: checkInManager.resumeTimer,
    skipCheckIn: checkInManager.skipCheckIn,
    requestNotificationPermission: checkInManager.requestNotificationPermission,
  }
}
