import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Tab } from './types'

const api = vi.hoisted(() => ({
  fetchProjects: vi.fn(),
  fetchTabs: vi.fn(),
  fetchTabTotalTime: vi.fn(),
}))

vi.mock('./api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./api')>()
  return { ...actual, ...api }
})

const auth = vi.hoisted(() => ({
  isAdmin: true,
  isLoading: false,
  logout: vi.fn(),
  getValidToken: vi.fn(),
}))

vi.mock('./hooks/useAuth', () => ({
  useAuth: () => auth,
}))

const checkIn = vi.hoisted(() => ({
  isCheckInPending: false,
  formattedAwayTime: '0m',
  resumeTimer: vi.fn(),
  skipCheckIn: vi.fn(),
}))

vi.mock('./hooks/useCheckIn', () => ({
  useCheckIn: () => checkIn,
}))

vi.mock('./components/TabBar', () => ({ TabBar: () => null }))
vi.mock('./components/ProjectStack', () => ({ ProjectStack: () => null }))
vi.mock('./components/ArchivedRow', () => ({ ArchivedRow: () => null }))
vi.mock('./components/RunningTimerSummary', () => ({ RunningTimerSummary: () => null }))
vi.mock('./components/CheckInModal', () => ({ CheckInModal: () => null }))
vi.mock('./components/CheckInSettings', () => ({ CheckInSettings: () => null }))

import App from './App'
import { useProjectStore } from './store/useProjectStore'
import { useTabStore } from './store/useTabStore'

const tabs: Tab[] = [
  { id: 'top-deck', name: 'Top Deck', visibility: 'public', sortOrder: 0, createdAt: '2025-01-01' },
  { id: 'work', name: 'Work', visibility: 'private', sortOrder: 1, createdAt: '2025-01-02' },
]

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe('App Tab totals', () => {
  beforeEach(() => {
    localStorage.clear()
    auth.getValidToken.mockResolvedValue(null)
    api.fetchProjects.mockResolvedValue({ projects: [] })
    api.fetchTabs.mockResolvedValue({ tabs })
    useProjectStore.setState({ projects: [], isLoading: false, error: null })
    useTabStore.setState({
      tabs,
      activeTabId: 'work',
      isLoading: false,
      isReordering: false,
      error: null,
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('ignores a remembered Tab total that resolves after the Top Deck total', async () => {
    const workTotal = deferred<{ totalSeconds: number }>()
    const topDeckTotal = deferred<{ totalSeconds: number }>()
    api.fetchTabTotalTime.mockImplementation((tabId: string) => (
      tabId === 'work' ? workTotal.promise : topDeckTotal.promise
    ))

    render(
      <MemoryRouter>
        <App />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(api.fetchTabTotalTime).toHaveBeenCalledWith('work')
      expect(api.fetchTabTotalTime).toHaveBeenCalledWith('top-deck')
    })
    expect(api.fetchTabTotalTime).toHaveBeenCalledTimes(2)

    await act(async () => {
      topDeckTotal.resolve({ totalSeconds: 200 })
      await topDeckTotal.promise
    })
    expect(await screen.findByText(/Total investment: 3m 20s/)).toBeTruthy()

    await act(async () => {
      workTotal.resolve({ totalSeconds: 100 })
      await workTotal.promise
    })

    expect(screen.queryByText(/Total investment: 1m 40s/)).toBeNull()
    expect(screen.getByText(/Total investment: 3m 20s/)).toBeTruthy()
  })
})
