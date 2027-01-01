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

const discoveredTimerA: Timer = {
  ...runningTimer,
  id: 'timer-a',
  projectId: 'project-archived',
  stepId: 'step-archived',
  description: 'Archived work',
  projectTitle: 'Archived Project',
  stepContent: 'Archived Step',
}

const discoveredTimerB: Timer = {
  ...runningTimer,
  id: 'timer-b',
  projectId: 'project-deleted',
  stepId: 'step-deleted',
  description: 'Deleted work',
  elapsedSeconds: 100,
  projectTitle: 'Deleted Project',
  stepContent: 'Unmounted Step',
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
      runningTimers: new Map([[runningTimer.id, runningTimer]]),
      runningTimerId: runningTimer.id,
      loadRunningTimers: vi.fn(),
      startTimerById: vi.fn(),
      stopTimerById: vi.fn(),
      error: null,
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('shows the running work context and updates elapsed time live', () => {
    render(<RunningTimerSummary isAdmin />)

    expect(screen.getByRole('region', { name: 'Running timer: Project Tracker · Ship the upgrade' })).toBeTruthy()
    expect(screen.getByText('Project Tracker · Ship the upgrade')).toBeTruthy()
    expect(screen.getByText('Prepare release')).toBeTruthy()
    expect(screen.getByText('00:01:15')).toBeTruthy()

    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(screen.getByText('00:01:16')).toBeTruthy()
  })

  it('discovers every running Timer with query context, stable ordering, and independent ticking', () => {
    useProjectStore.setState({ projects: [] })
    useTimerStore.setState({
      timers: new Map(),
      runningTimers: new Map([
        [discoveredTimerB.id, discoveredTimerB],
        [discoveredTimerA.id, discoveredTimerA],
      ]),
      runningTimerId: discoveredTimerB.id,
    })
    render(<RunningTimerSummary isAdmin />)

    const regions = screen.getAllByRole('region')
    expect(regions.map((region) => region.getAttribute('aria-label'))).toEqual([
      'Running timer: Archived Project · Archived Step',
      'Running timer: Deleted Project · Unmounted Step',
    ])
    expect(screen.getByText('Archived Project · Archived Step')).toBeTruthy()
    expect(screen.getByText('Deleted Project · Unmounted Step')).toBeTruthy()
    expect(screen.getByText('00:01:15')).toBeTruthy()
    expect(screen.getByText('00:02:45')).toBeTruthy()
    expect(regions[0].parentElement?.className).toContain('flex-wrap')
    for (const region of regions) {
      expect(region.className).toContain('max-w-full')
      expect(region.className).toContain('motion-safe:animate-pulse')
      expect(region.className).toContain('motion-reduce:animate-none')
    }

    act(() => {
      vi.advanceTimersByTime(1000)
    })

    expect(screen.getByText('00:01:16')).toBeTruthy()
    expect(screen.getByText('00:02:46')).toBeTruthy()
    expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual([
      'Running timer: Archived Project · Archived Step',
      'Running timer: Deleted Project · Unmounted Step',
    ])

    act(() => {
      useTimerStore.setState({
        runningTimers: new Map([
          [discoveredTimerA.id, discoveredTimerA],
          [discoveredTimerB.id, discoveredTimerB],
        ]),
      })
    })
    expect(screen.getAllByRole('region').map((region) => region.getAttribute('aria-label'))).toEqual([
      'Running timer: Archived Project · Archived Step',
      'Running timer: Deleted Project · Unmounted Step',
    ])
  })

  it('targets only the selected discovered Timer with an accessible control', () => {
    const stopTimerById = vi.fn()
    useProjectStore.setState({ projects: [] })
    useTimerStore.setState({
      timers: new Map(),
      runningTimers: new Map([
        [discoveredTimerA.id, discoveredTimerA],
        [discoveredTimerB.id, discoveredTimerB],
      ]),
      runningTimerId: discoveredTimerB.id,
      stopTimerById,
    })
    render(<RunningTimerSummary isAdmin />)

    fireEvent.click(screen.getByRole('button', {
      name: 'Pause timer: Deleted Project · Unmounted Step',
    }))

    expect(stopTimerById).toHaveBeenCalledTimes(1)
    expect(stopTimerById).toHaveBeenCalledWith({ id: 'timer-b', stepId: 'step-deleted' })
  })

  it('does not mix paused cards into the running collection', () => {
    const pausedTimer = { ...runningTimer, id: 'timer-paused', isRunning: false, startedAt: null }
    useTimerStore.setState({
      timers: new Map([['step-1', [runningTimer, pausedTimer]]]),
      runningTimers: new Map([[runningTimer.id, runningTimer]]),
    })
    render(<RunningTimerSummary isAdmin />)

    expect(screen.getAllByRole('region')).toHaveLength(1)
    expect(screen.queryByRole('region', { name: /^Paused timer:/ })).toBeNull()
  })

  it('discovers running Timers only after authenticated mount', () => {
    const loadRunningTimers = vi.fn()
    useTimerStore.setState({
      timers: new Map(),
      runningTimers: new Map(),
      runningTimerId: null,
      loadRunningTimers,
    })
    const { rerender } = render(<RunningTimerSummary isAdmin={false} />)
    expect(loadRunningTimers).not.toHaveBeenCalled()

    rerender(<RunningTimerSummary isAdmin />)

    expect(loadRunningTimers).toHaveBeenCalledTimes(1)
  })

  it('refreshes the complete snapshot on focus and visibility without polling', () => {
    const loadRunningTimers = vi.fn()
    const visibilityState = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    useTimerStore.setState({ loadRunningTimers })
    const { rerender } = render(<RunningTimerSummary isAdmin />)
    expect(loadRunningTimers).toHaveBeenCalledTimes(1)

    fireEvent.focus(window)
    expect(loadRunningTimers).toHaveBeenCalledTimes(2)

    visibilityState.mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    expect(loadRunningTimers).toHaveBeenCalledTimes(2)

    visibilityState.mockReturnValue('visible')
    fireEvent(document, new Event('visibilitychange'))
    expect(loadRunningTimers).toHaveBeenCalledTimes(3)

    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(loadRunningTimers).toHaveBeenCalledTimes(3)

    rerender(<RunningTimerSummary isAdmin={false} />)
    fireEvent.focus(window)
    fireEvent(document, new Event('visibilitychange'))
    expect(loadRunningTimers).toHaveBeenCalledTimes(3)
  })

  it('offers pause while running and continue when paused', () => {
    const stopTimerById = vi.fn()
    const startTimerById = vi.fn()
    useTimerStore.setState({ stopTimerById, startTimerById })
    const { rerender } = render(<RunningTimerSummary isAdmin />)

    fireEvent.click(screen.getByRole('button', { name: 'Pause timer: Project Tracker · Ship the upgrade' }))
    expect(stopTimerById).toHaveBeenCalledWith({ id: 'timer-1', stepId: 'step-1' })

    useTimerStore.setState({
      timers: new Map([['step-1', [{ ...runningTimer, isRunning: false, startedAt: null }]]]),
      runningTimers: new Map(),
      runningTimerId: null,
    })
    rerender(<RunningTimerSummary isAdmin />)
    expect(screen.getByRole('region', { name: 'Paused timer: Project Tracker · Ship the upgrade' }).getAttribute('data-running')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Continue timer: Project Tracker · Ship the upgrade' }))
    expect(startTimerById).toHaveBeenCalledWith({ id: 'timer-1', stepId: 'step-1' })
  })

  it('continues the most recently running discovered Timer as the sole paused fallback', () => {
    const startTimerById = vi.fn()
    const earlierTimer = {
      ...discoveredTimerA,
      startedAt: '2025-01-01T00:00:00.000Z',
    }
    const latestTimer = {
      ...discoveredTimerB,
      startedAt: '2025-01-01T00:00:05.000Z',
    }
    useProjectStore.setState({ projects: [] })
    useTimerStore.setState({
      timers: new Map([
        [earlierTimer.stepId, [earlierTimer]],
        [latestTimer.stepId, [latestTimer]],
      ]),
      runningTimers: new Map([
        [earlierTimer.id, earlierTimer],
        [latestTimer.id, latestTimer],
      ]),
      runningTimerId: earlierTimer.id,
      startTimerById,
    })
    const { rerender } = render(<RunningTimerSummary isAdmin />)

    useTimerStore.setState({
      timers: new Map([
        [earlierTimer.stepId, [{ ...earlierTimer, isRunning: false, startedAt: null }]],
        [latestTimer.stepId, [{ ...latestTimer, isRunning: false, startedAt: null }]],
      ]),
      runningTimers: new Map(),
      runningTimerId: null,
    })
    rerender(<RunningTimerSummary isAdmin />)

    const pausedRegions = screen.getAllByRole('region', { name: /^Paused timer:/ })
    expect(pausedRegions).toHaveLength(1)
    expect(pausedRegions[0].getAttribute('aria-label')).toBe('Paused timer: Deleted Project · Unmounted Step')

    fireEvent.click(screen.getByRole('button', { name: 'Continue timer: Deleted Project · Unmounted Step' }))
    expect(startTimerById).toHaveBeenCalledWith({ id: latestTimer.id, stepId: latestTimer.stepId })
  })

  it('does not resurrect a stale or deleted running record as a paused fallback', () => {
    const { rerender } = render(<RunningTimerSummary isAdmin />)

    useTimerStore.setState({
      timers: new Map([['step-1', [runningTimer]]]),
      runningTimers: new Map(),
      runningTimerId: null,
    })
    rerender(<RunningTimerSummary isAdmin />)
    expect(screen.queryByRole('region')).toBeNull()

    useTimerStore.setState({
      timers: new Map([['step-1', [{ ...runningTimer, isRunning: false, startedAt: null }]]]),
    })
    rerender(<RunningTimerSummary isAdmin />)
    expect(screen.getByRole('region', { name: /^Paused timer:/ })).toBeTruthy()

    useTimerStore.setState({ timers: new Map() })
    rerender(<RunningTimerSummary isAdmin />)
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('hides private summaries and forgets paused fallback across authentication loss', () => {
    const { rerender } = render(<RunningTimerSummary isAdmin />)
    useTimerStore.setState({
      timers: new Map([['step-1', [{ ...runningTimer, isRunning: false, startedAt: null }]]]),
      runningTimers: new Map(),
      runningTimerId: null,
    })
    rerender(<RunningTimerSummary isAdmin />)
    expect(screen.getByRole('region', { name: /^Paused timer:/ })).toBeTruthy()

    rerender(<RunningTimerSummary isAdmin={false} />)
    expect(screen.queryByRole('region')).toBeNull()

    rerender(<RunningTimerSummary isAdmin />)
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('keeps quick controls behind the existing admin permission', () => {
    render(<RunningTimerSummary isAdmin={false} />)

    expect(screen.queryByRole('button', { name: 'Pause timer: Project Tracker · Ship the upgrade' })).toBeNull()
  })

  it('stays visibly highlighted without requiring animation and fits narrow layouts', () => {
    render(<RunningTimerSummary isAdmin />)

    const region = screen.getByRole('region', { name: 'Running timer: Project Tracker · Ship the upgrade' })
    expect(region.className).toContain('max-w-full')
    expect(region.className).toContain('motion-safe:animate-pulse')
    expect(region.getAttribute('data-running')).toBe('true')
  })

  it('does not render a summary on a fresh load with only unremembered paused records', () => {
    useTimerStore.setState({
      timers: new Map([['step-1', [{ ...runningTimer, isRunning: false, startedAt: null }]]]),
      runningTimers: new Map(),
      runningTimerId: null,
    })
    render(<RunningTimerSummary isAdmin />)

    expect(screen.queryByRole('region', { name: 'Running timer: Project Tracker · Ship the upgrade' })).toBeNull()
  })

  it('shows lifecycle errors even when no Timer summary can be rendered', () => {
    useTimerStore.setState({
      timers: new Map(),
      runningTimers: new Map(),
      runningTimerId: null,
      error: 'Network unavailable',
    })
    render(<RunningTimerSummary isAdmin />)

    expect(screen.getByRole('alert').textContent).toBe('Network unavailable')
    expect(screen.queryByRole('region', { name: 'Running timer: Project Tracker · Ship the upgrade' })).toBeNull()
  })
})
