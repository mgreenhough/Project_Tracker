import { memo, useEffect, useState } from 'react'
import { useProjectStore } from '../store/useProjectStore'
import { useTimerStore } from '../store/useTimerStore'

interface RunningTimerSummaryProps {
  isAdmin: boolean
}

export const RunningTimerSummary = memo(function RunningTimerSummary({ isAdmin }: RunningTimerSummaryProps) {
  const runningTimerId = useTimerStore((state) => state.runningTimerId)
  const lifecycleError = useTimerStore((state) => state.error)
  const [lastRunningTimerId, setLastRunningTimerId] = useState<string | null>(null)
  const timerId = runningTimerId ?? lastRunningTimerId
  const timer = useTimerStore((state) => {
    if (!timerId) return null
    for (const timers of state.timers.values()) {
      const activeTimer = timers.find((candidate) => candidate.id === timerId)
      if (activeTimer) return activeTimer
    }
    return null
  })
  const project = useProjectStore((state) =>
    timer ? state.projects.find((candidate) => candidate.id === timer.projectId) : undefined
  )
  const startTimerById = useTimerStore((state) => state.startTimerById)
  const stopTimerById = useTimerStore((state) => state.stopTimerById)
  const getTimerDisplayTime = useTimerStore((state) => state.getTimerDisplayTime)
  const [displayTime, setDisplayTime] = useState(() =>
    timer ? getTimerDisplayTime(timer.id, timer.stepId) : '00:00:00'
  )

  useEffect(() => {
    if (runningTimerId) setLastRunningTimerId(runningTimerId)
  }, [runningTimerId])

  useEffect(() => {
    if (!timer) return
    const updateDisplayTime = () => setDisplayTime(getTimerDisplayTime(timer.id, timer.stepId))
    updateDisplayTime()
    if (!timer.isRunning) return
    const intervalId = setInterval(updateDisplayTime, 1000)
    return () => clearInterval(intervalId)
  }, [getTimerDisplayTime, timer, timer?.id, timer?.stepId])

  const errorMessage = lifecycleError
    ? <p role="alert" className="rounded-md border border-red-400/30 bg-red-400/10 px-3 py-2 text-xs text-red-300">{lifecycleError}</p>
    : null
  if (!timer) return errorMessage

  const step = project?.steps.find((candidate) => candidate.id === timer.stepId)
  const workContext = [project?.title, step?.content].filter(Boolean).join(' · ')
  const isRunning = timer.isRunning

  return (
    <>
      {errorMessage}
      <section
        aria-label={isRunning ? 'Running timer' : 'Paused timer'}
        data-running={isRunning}
        className={`flex min-w-0 max-w-full items-center gap-3 rounded-lg border px-3 py-2 motion-reduce:animate-none ${
          isRunning
            ? 'border-neon-green/50 bg-neon-green/10 text-neon-green motion-safe:animate-pulse'
            : 'border-gray-700 bg-gray-900/80 text-gray-400'
        }`}
      >
        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${isRunning ? 'bg-neon-green' : 'bg-gray-500'}`} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide">{isRunning ? 'Running' : 'Paused'}</span>
            <time aria-label="Elapsed time" className="shrink-0 font-mono text-sm font-bold tabular-nums">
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
            aria-label={isRunning ? 'Pause timer' : 'Continue timer'}
            className="shrink-0 rounded-md border border-current/40 px-2 py-1 text-xs font-medium hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
          >
            {isRunning ? 'Pause' : 'Continue'}
          </button>
        )}
      </section>
    </>
  )
})
