import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Tab } from '../types'

const api = vi.hoisted(() => ({
  fetchTabs: vi.fn(),
  createTab: vi.fn(),
  updateTab: vi.fn(),
  deleteTab: vi.fn(),
  saveTabOrder: vi.fn(),
}))

vi.mock('../api', () => api)

import { useTabStore } from './useTabStore'

const tabs: Tab[] = [
  { id: 'general', name: 'General', visibility: 'public', sortOrder: 0, createdAt: '2025-01-01' },
  { id: 'top-deck', name: 'Top Deck', visibility: 'public', sortOrder: 1, createdAt: '2025-01-02' },
  { id: 'work', name: 'Work', visibility: 'private', sortOrder: 2, createdAt: '2025-01-03' },
]

describe('Tab store', () => {
  beforeEach(() => {
    localStorage.clear()
    useTabStore.setState({
      tabs: [],
      activeTabId: null,
      isLoading: false,
      isReordering: false,
      error: null,
    })
    api.fetchTabs.mockResolvedValue({ tabs })
    api.saveTabOrder.mockReset()
  })

  it('defaults to Top Deck when no active Tab is remembered', async () => {
    await useTabStore.getState().loadTabs()

    expect(useTabStore.getState().activeTabId).toBe('top-deck')
  })

  it('falls back to the first available Tab when Top Deck is absent', async () => {
    api.fetchTabs.mockResolvedValue({ tabs: [tabs[0], tabs[2]] })

    await useTabStore.getState().loadTabs()

    expect(useTabStore.getState().activeTabId).toBe('general')
  })

  it('opens on Top Deck even when a different valid Tab was remembered', async () => {
    useTabStore.getState().setActiveTabId('work')

    await useTabStore.getState().loadTabs()

    expect(useTabStore.getState().activeTabId).toBe('top-deck')
  })

  it('falls back to Top Deck when the remembered Tab no longer exists', async () => {
    useTabStore.getState().setActiveTabId('deleted-tab')

    await useTabStore.getState().loadTabs()

    expect(useTabStore.getState().activeTabId).toBe('top-deck')
  })

  it('persists an active Tab selection in browser storage', () => {
    useTabStore.getState().setActiveTabId('work')

    expect(localStorage.getItem('tab-tracker-storage')).toContain('"activeTabId":"work"')
  })

  it('replaces optimistic order with the order confirmed by the server', async () => {
    const savedTabs = [
      { ...tabs[2], sortOrder: 0 },
      { ...tabs[0], sortOrder: 1 },
      { ...tabs[1], sortOrder: 2 },
    ]
    useTabStore.setState({ tabs })
    api.saveTabOrder.mockResolvedValue({ tabs: savedTabs })

    await useTabStore.getState().reorderTabs(['work', 'general', 'top-deck'])

    expect(api.saveTabOrder).toHaveBeenCalledWith(['work', 'general', 'top-deck'])
    expect(useTabStore.getState().tabs.map((tab) => tab.id)).toEqual(['work', 'general', 'top-deck'])
    expect(useTabStore.getState().tabs.map((tab) => tab.sortOrder)).toEqual([0, 1, 2])
  })

  it('restores the prior order and reports a failed reorder', async () => {
    useTabStore.setState({ tabs })
    api.saveTabOrder.mockRejectedValue(new Error('Network unavailable'))

    await useTabStore.getState().reorderTabs(['work', 'general', 'top-deck'])

    expect(useTabStore.getState().tabs.map((tab) => tab.id)).toEqual(['general', 'top-deck', 'work'])
    expect(useTabStore.getState().error).toBe('Network unavailable')
  })
})
