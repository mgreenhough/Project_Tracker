import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { useTabStore } from '../store/useTabStore'
import { TabBar } from './TabBar'

describe('TabBar', () => {
  afterEach(cleanup)

  beforeEach(() => {
    useTabStore.setState({
      tabs: [
        { id: 'general', name: 'General', visibility: 'public', sortOrder: 0, createdAt: '2025-01-01' },
        { id: 'top-deck', name: 'Top Deck', visibility: 'public', sortOrder: 1, createdAt: '2025-01-02' },
      ],
      activeTabId: 'top-deck',
      isLoading: false,
      error: null,
    })
  })

  it('visibly highlights the active Top Deck Tab', () => {
    render(<TabBar isAdmin={false} />)

    const activeTab = screen.getByRole('tab', { name: /Top Deck/ })
    expect(activeTab.getAttribute('aria-selected')).toBe('true')
    expect(activeTab.classList.contains('border-neon-blue')).toBe(true)
  })

  it('shows an error when the server rejects a reorder', () => {
    useTabStore.setState({ error: 'Network unavailable' })
    render(<TabBar isAdmin={false} />)

    expect(screen.getByRole('alert').textContent).toContain('Network unavailable')
  })
})
