import { memo, useEffect, useMemo, useState } from 'react'
import { useProjectStore } from '../store/useProjectStore'
import { useTimerStore } from '../store/useTimerStore'
import type { Timer } from '../types'

interface RunningTimerSummaryProps {
  isAdmin: boolean
}

interface TimerSummaryCardProps extends RunningTimerSummaryProps {
  timer: Timer
}

const TimerSummaryCard = memo(function TimerSummaryCard({ timer, isAdmin }: TimerSummaryCardProps) {
  const project = useProjectStore((state) =>
    state.projects.find((candidate) => candidate.id === timer.projectId)
  )
  const startTimerById = useTimerStore((state) => state.startTimerById)
  const stopTimerById = useTimerStore((state) => state.stopTimerById)
  const getTimerDisplayTime = useTimerStore((state) => state.getTimerDisplayTime)
  const [displayTime, setDisplayTime] = useState(() => getTimerDisplayTime(timer.id, timer.stepId))

  useEffect(() => {
    const updateDisplayTime = () => setDisplayTime(getTimerDisplayTime(timer.id, timer.stepId))
    updateDisplayTime()
    if (!timer.isRunning) return
    const intervalId = setInterval(updateDisplayTime, 1000)
    return () => clearInterval(intervalId)
  }, [getTimerDisplayTime, timer])

  const step = project?.steps.find((candidate) => candidate.id === timer.stepId)
  const workContext = [
    project?.title ?? timer.projectTitle,
    step?.content ?? timer.stepContent,
  ].filter(Boolean).join(' · ')
  const displayContext = workContext || timer.description || `Timer ${timer.id}`
  const isRunning = timer.isRunning

  return (
    <section
      aria-label={`${isRunning ? 'Running' : 'Paused'} timer: ${displayContext}`}
      data-running={isRunning}
      className={`flex min-w-0 w-full max-w-full items-center gap-3 rounded-lg border px-3 py-2 motion-reduce:animate-none sm:w-80 ${
        isRunning
          ? 'border-neon-green/50 bg-neon-green/10 text-neon-green motion-safe:animate-pulse'
          : 'border-gray-700 bg-gray-900/80 text-gray-400'
      }`}
    >
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${isRunning ? 'bg-neon-green' : 'bg-gray-500'}`} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide">{isRunning ? 'Running' : 'Paused'}</span>
          <time aria-label={`Elapsed time for ${displayContext}`} className="shrink-0 font-mono text-sm font-bold tabular-nums">
            {displayTime}
          </time>
        </div>
        <p className="truncate text-xs text-gray-200" title={workContext || timer.description || 'Timer'}>
          {workContext || timer.description || 'Timer'}
        </p>
        {workContext && timer.description && (
          <p className="truncate text-[11px] text-gray-400" title={timer.description}>
            {timer.description}
          </p>
        )}
      </div>
      {isAdmin && (
        <button
          type="button"
          onClick={() => isRunning
            ? stopTimerById({ id: timer.id, stepId: timer.stepId })
            : startTimerById({ id: timer.id, stepId: timer.stepId })}
          aria-label={`${isRunning ? 'Pause' : 'Continue'} timer: ${displayContext}`}
          className="shrink-0 rounded-md border border-current/40 px-2 py-1 text-xs font-medium hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          {isRunning ? 'Pause' : 'Continue'}
        </button>
      )}
    </section>
  )
})

export const RunningTimerSummary = memo(function RunningTimerSummary({ isAdmin }: RunningTimerSummaryProps) {
  const runningTimers = useTimerStore((state) => state.runningTimers)
  const lifecycleError = useTimerStore((state) => state.error)
  const loadRunningTimers = useTimerStore((state) => state.loadRunningTimers)
  const [lastRunningTimerId, setLastRunningTimerId] = useState<string | null>(null)
  const orderedRunningTimers = useMemo(() => Array.from(runningTimers.values()).sort((a, b) => {
    const startedAtOrder = (a.startedAt ?? '').localeCompare(b.startedAt ?? '')
    return startedAtOrder || a.id.localeCompare(b.id)
  }), [runningTimers])
  const currentRunningTimerId = orderedRunningTimers[orderedRunningTimers.length - 1]?.id ?? null
  const hasRunningTimers = orderedRunningTimers.length > 0
  const pausedTimer = useTimerStore((state) => {
    if (hasRunningTimers || !lastRunningTimerId) return null
    for (const timers of state.timers.values()) {
      const timer = timers.find((candidate) => candidate.id === lastRunningTimerId && !candidate.isRunning)
      if (timer) return timer
    }
    return null
  })

  useEffect(() => {
    if (!isAdmin) return

    const refreshRunningTimers = () => void loadRunningTimers()
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshRunningTimers()
    }

    refreshRunningTimers()
    window.addEventListener('focus', refreshRunningTimers)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.removeEventListener('focus', refreshRunningTimers)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isAdmin, loadRunningTimers])

  useEffect(() => {
    if (!isAdmin) {
      setLastRunningTimerId(null)
    } else if (currentRunningTimerId) {
      setLastRunningTimerId(currentRunningTimerId)
    }
  }, [currentRunningTimerId, isAdmin])

  const summaryTimers = !isAdmin
    ? []
    : hasRunningTimers ? orderedRunningTimers : pausedTimer ? [pausedTimer] : []

  return (
    <>
      {isAdmin && lifecycleError && (
        <p role="alert" className="rounded-md border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs text-red-300">{lifecycleError}</p>
      )}
      {summaryTimers.length > 0 && (
        <div className="flex min-w-0 max-w-full flex-wrap items-stretch gap-3 sm:justify-end">
          {summaryTimers.map((timer) => (
            <TimerSummaryCard key={timer.id} timer={timer} isAdmin={isAdmin} />
          ))}
        </div>
      )}
    </>
  )
})
