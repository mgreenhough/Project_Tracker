import { cleanup, fireEvent, render, screen, act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RunningTimerSummary } from './RunningTimerSummary'
import { useProjectStore } from '../store/useProjectStore'
import { useTimerStore } from '../store/useTimerStore'
import type { Project, Timer } from '../types'

const runningTimer: Timer = {
  id: 'timer-1',
  stepId: 'step-1',
  projectId: 'project-1',
  description: 'Prepare release',
  elapsedSeconds: 10,
  isRunning: true,
  startedAt: '2025-01-01T00:00:00.000Z',
  checkInDisabled: false,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
}

const project: Project = {
  id: 'project-1',
  title: 'Project Tracker',
  description: null,
  priorityIndex: 0,
  isPublic: true,
  isArchived: false,
  isDeleted: false,
  dueDate: null,
  tabId: null,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  steps: [{
    id: 'step-1',
    projectId: 'project-1',
    content: 'Ship the upgrade',
    status: 'CLEAR',
    stepOrder: 0,
    dueDate: null,
    timerCount: 1,
    notes: [],
    attachments: [],
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
  }],
}

describe('Running timer summary', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-01-01T00:01:05.000Z'))
    useProjectStore.setState({ projects: [project] })
    useTimerStore.setState({
      timers: new Map([['step-1', [runningTimer]]]),
      runningTimerId: runningTimer.id,
    })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('shows the running work context and updates elapsed time live', () => {
    render(<RunningTimerSummary isAdmin />)

    expect(screen.getByRole('region', { name: 'Running timer' })).toBeTruthy()
    expect(screen.getByText('Project Tracker · Ship the upgrade')).toBeTruthy()
    expect(screen.getByText('Prepare release')).toBeTruthy()
    expect(screen.getByText('00:01:15')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(screen.getByText('00:01:16')).toBeTruthy()
  })

  it('offers pause while running and continue when paused', () => {
    const stopTimerById = vi.fn()
    const startTimerById = vi.fn()
    useTimerStore.setState({ stopTimerById, startTimerById })
    const { rerender } = render(<RunningTimerSummary isAdmin />)

    fireEvent.click(screen.getByRole('button', { name: 'Pause timer' }))
    expect(stopTimerById).toHaveBeenCalledWith({ id: 'timer-1', stepId: 'step-1' })

    useTimerStore.setState({
      timers: new Map([['step-1', [{ ...runningTimer, isRunning: false, startedAt: null }]]]),
      runningTimerId: null,
    })
    rerender(<RunningTimerSummary isAdmin />)
    expect(screen.getByRole('region', { name: 'Paused timer' }).getAttribute('data-running')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Continue timer' }))
    expect(startTimerById).toHaveBeenCalledWith({ id: 'timer-1', stepId: 'step-1' })
  })

  it('keeps quick controls behind the existing admin permission', () => {
    render(<RunningTimerSummary isAdmin={false} />)

    expect(screen.queryByRole('button', { name: 'Pause timer' })).toBeNull()
  })

  it('stays visibly highlighted without requiring animation and fits narrow layouts', () => {
    render(<RunningTimerSummary isAdmin />)

    const region = screen.getByRole('region', { name: 'Running timer' })
    expect(region.className).toContain('max-w-full')
    expect(region.className).toContain('motion-safe:animate-pulse')
    expect(region.getAttribute('data-running')).toBe('true')
  })

  it('does not render a summary when there is no running timer', () => {
    useTimerStore.setState({ timers: new Map(), runningTimerId: null })
    render(<RunningTimerSummary isAdmin />)

    expect(screen.queryByRole('region', { name: 'Running timer' })).toBeNull()
  })

  it('shows lifecycle errors even when no Timer summary can be rendered', () => {
    useTimerStore.setState({
      timers: new Map(),
      runningTimerId: null,
      error: 'Network unavailable',
    })
    render(<RunningTimerSummary isAdmin />)

    expect(screen.getByRole('alert').textContent).toBe('Network unavailable')
    expect(screen.queryByRole('region', { name: 'Running timer' })).toBeNull()
  })
})
