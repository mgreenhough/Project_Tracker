import { memo, useState, useEffect, useCallback, useRef } from 'react'
import { useTimerStore } from '../store/useTimerStore'
import type { Timer } from '../types'

interface TimerItemProps {
  timer: Timer
  stepId: string
  isAdmin: boolean
}

// Helper to format seconds as HH:MM:SS
function formatTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

// Helper to parse HH:MM:SS to seconds
function parseTime(timeStr: string): number | null {
  const parts = timeStr.split(':')
  if (parts.length !== 3) return null

  const hours = parseInt(parts[0], 10)
  const minutes = parseInt(parts[1], 10)
  const seconds = parseInt(parts[2], 10)

  if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) return null
  if (minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) return null

  return hours * 3600 + minutes * 60 + seconds
}

export const TimerItem = memo(function TimerItem({ timer, stepId, isAdmin }: TimerItemProps) {
  const startTimerById = useTimerStore((s) => s.startTimerById)
  const stopTimerById = useTimerStore((s) => s.stopTimerById)
  const resetTimerById = useTimerStore((s) => s.resetTimerById)
  const removeTimer = useTimerStore((s) => s.removeTimer)
  const updateTimerById = useTimerStore((s) => s.updateTimerById)

  const [displayTime, setDisplayTime] = useState(() => {
    let totalSeconds = timer.elapsedSeconds
    if (timer.isRunning && timer.startedAt) {
      totalSeconds += Math.floor((Date.now() - new Date(timer.startedAt).getTime()) / 1000)
    }
    return formatTime(totalSeconds)
  })

  // Update display time every second if running
  useEffect(() => {
    if (!timer.isRunning) {
      setDisplayTime(formatTime(timer.elapsedSeconds))
      return
    }

    const interval = setInterval(() => {
      let totalSeconds = timer.elapsedSeconds
      if (timer.startedAt) {
        totalSeconds += Math.floor((Date.now() - new Date(timer.startedAt).getTime()) / 1000)
      }
      setDisplayTime(formatTime(totalSeconds))
    }, 1000)

    return () => clearInterval(interval)
  }, [timer.isRunning, timer.elapsedSeconds, timer.startedAt])

  const handlePlayPause = useCallback(() => {
    if (timer.isRunning) {
      stopTimerById({ id: timer.id, stepId })
    } else {
      startTimerById({ id: timer.id, stepId })
    }
  }, [timer.isRunning, timer.id, stepId, startTimerById, stopTimerById])

  const handleReset = useCallback(() => {
    resetTimerById({ id: timer.id, stepId })
  }, [timer.id, stepId, resetTimerById])

  const handleDelete = useCallback(() => {
    void removeTimer({ id: timer.id, stepId })
  }, [timer.id, stepId, removeTimer])

  const handleDescriptionChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    updateTimerById(timer.id, stepId, { description: e.target.value })
  }, [timer.id, stepId, updateTimerById])

  const handleDescriptionKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur()
    }
  }, [])

  // Manual time editing
  const [editingTime, setEditingTime] = useState(false)
  const [timeInputValue, setTimeInputValue] = useState(displayTime)
  const timeInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!editingTime) {
      setTimeInputValue(displayTime)
    }
  }, [displayTime, editingTime])

  useEffect(() => {
    if (editingTime && timeInputRef.current) {
      timeInputRef.current.focus()
      timeInputRef.current.select()
    }
  }, [editingTime])

  const handleTimeClick = useCallback(() => {
    if (!isAdmin || timer.isRunning) return
    setEditingTime(true)
  }, [isAdmin, timer.isRunning])

  const handleTimeConfirm = useCallback(() => {
    const newSeconds = parseTime(timeInputValue)
    if (newSeconds !== null) {
      updateTimerById(timer.id, stepId, { elapsedSeconds: newSeconds })
    }
    setEditingTime(false)
  }, [timeInputValue, timer.id, stepId, updateTimerById])

  const handleTimeCancel = useCallback(() => {
    setTimeInputValue(displayTime)
    setEditingTime(false)
  }, [displayTime])

  const handleTimeKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleTimeConfirm()
    } else if (e.key === 'Escape') {
      handleTimeCancel()
    }
  }, [handleTimeConfirm, handleTimeCancel])

  const handleTimeChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    // Only allow digits and colons
    const value = e.target.value.replace(/[^0-9:]/g, '')
    setTimeInputValue(value)
  }, [])

  return (
    <div className="flex flex-col gap-0 py-0.5 w-full">
      {/* Description input — full width, aligned with timer below */}
      <input
        type="text"
        value={timer.description}
        onChange={handleDescriptionChange}
        onKeyDown={handleDescriptionKeyDown}
        placeholder="Timer description..."
        disabled={!isAdmin}
        className="w-full bg-transparent border-b border-gray-700 text-gray-300 placeholder-gray-600 outline-none focus:border-neon-blue text-sm leading-tight"
      />

      {/* Controls row: time + buttons */}
      <div className="flex items-center gap-2 mt-0.5">
        {/* Time display - editable for admins when timer is stopped */}
        {editingTime && isAdmin ? (
          <input
            ref={timeInputRef}
            type="text"
            value={timeInputValue}
            onChange={handleTimeChange}
            onBlur={handleTimeConfirm}
            onKeyDown={handleTimeKeyDown}
            className="font-mono text-sm w-20 text-center bg-transparent border-b border-neon-blue text-neon-blue outline-none shrink-0"
            placeholder="HH:MM:SS"
            maxLength={8}
          />
        ) : (
          <span
            className={`font-mono text-sm w-20 text-center shrink-0 ${timer.isRunning ? 'text-neon-green' : 'text-gray-400'} ${isAdmin && !timer.isRunning ? 'cursor-pointer hover:text-neon-blue' : ''}`}
            onClick={handleTimeClick}
            title={isAdmin && !timer.isRunning ? 'Click to edit time' : ''}
          >
            {displayTime}
          </span>
        )}

        {/* Play/Pause button */}
        {isAdmin && (
          <button
            type="button"
            onClick={handlePlayPause}
            className={`w-7 h-7 flex items-center justify-center rounded active:bg-white/5 transition-colors shrink-0 ${
              timer.isRunning ? 'text-neon-green' : 'text-gray-400'
            } hover:text-neon-blue`}
            title={timer.isRunning ? 'Pause timer' : 'Start timer'}
          >
            {timer.isRunning ? '⏸' : '▶'}
          </button>
        )}

        {/* Reset button */}
        {isAdmin && (
          <button
            type="button"
            onClick={handleReset}
            className="w-7 h-7 flex items-center justify-center rounded active:bg-white/5 transition-colors text-gray-400 hover:text-neon-yellow shrink-0"
            title="Reset timer"
          >
            ↺
          </button>
        )}

        {/* Check-in disable toggle */}
        {isAdmin && (
          <button
            type="button"
            onClick={() => updateTimerById(timer.id, stepId, { checkInDisabled: !timer.checkInDisabled })}
            className={`w-7 h-7 flex items-center justify-center rounded active:bg-white/5 transition-colors shrink-0 ${
              timer.checkInDisabled ? 'text-gray-600' : 'text-neon-orange'
            } hover:text-neon-orange`}
            title={timer.checkInDisabled ? 'Check-in disabled (timer runs continuously)' : 'Enable check-in reminders'}
          >
            {timer.checkInDisabled ? '🔕' : '🔔'}
          </button>
        )}

        {/* Delete button */}
        {isAdmin && (
          <button
            type="button"
            onClick={handleDelete}
            className="w-7 h-7 flex items-center justify-center rounded active:bg-white/5 transition-colors text-gray-600 hover:text-neon-red shrink-0"
            title="Delete timer"
          >
            ×
          </button>
        )}
      </div>
    </div>
  )
})