import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useTabStore } from '../store/useTabStore'
import { TabBar } from './TabBar'

describe('TabBar', () => {
  const reorderTabs = vi.fn()

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  beforeEach(() => {
    reorderTabs.mockReset()
    useTabStore.setState({
      tabs: [
        { id: 'general', name: 'General', visibility: 'public', sortOrder: 0, createdAt: '2025-01-01' },
        { id: 'top-deck', name: 'Top Deck', visibility: 'public', sortOrder: 1, createdAt: '2025-01-02' },
      ],
      activeTabId: 'top-deck',
      isLoading: false,
      isReordering: false,
      error: null,
      reorderTabs,
    })
  })

  it('shows both selection and normalized Top Deck identity for an arbitrary ID', () => {
    const arbitraryId = '9b7e2605-70f2-4cd3-976f-c759b7f29433'
    useTabStore.setState({
      tabs: [
        { id: 'general', name: 'General', visibility: 'public', sortOrder: 0, createdAt: '2025-01-01' },
        { id: arbitraryId, name: '  tOp DeCk  ', visibility: 'public', sortOrder: 1, createdAt: '2025-01-02' },
      ],
      activeTabId: arbitraryId,
    })
    render(<TabBar isAdmin={false} />)

    const activeTab = screen.getByRole('tab', { name: /tOp DeCk/ })
    expect(activeTab.getAttribute('aria-selected')).toBe('true')
    expect(activeTab.classList.contains('border-neon-blue')).toBe(true)
    expect(activeTab.classList.contains('text-neon-pink')).toBe(true)
    expect(activeTab.classList.contains('after:bg-neon-pink')).toBe(true)
  })

  it('keeps inactive Top Deck identity independent of selection and renames', () => {
    useTabStore.setState({
      tabs: [
        { id: 'general', name: 'General', visibility: 'public', sortOrder: 0, createdAt: '2025-01-01' },
        { id: 'any-id', name: 'Top Deck', visibility: 'public', sortOrder: 1, createdAt: '2025-01-02' },
        { id: 'work', name: 'Work', visibility: 'private', sortOrder: 2, createdAt: '2025-01-03' },
      ],
      activeTabId: 'general',
    })
    render(<TabBar isAdmin={false} />)

    const topDeck = screen.getByRole('tab', { name: /Top Deck/ })
    const ordinaryActive = screen.getByRole('tab', { name: /General/ })
    const ordinaryInactive = screen.getByRole('tab', { name: /Work/ })
    expect(topDeck.getAttribute('aria-selected')).toBe('false')
    expect(topDeck.classList.contains('border-neon-pink')).toBe(true)
    expect(topDeck.classList.contains('text-neon-pink')).toBe(true)
    expect(topDeck.classList.contains('border-neon-blue')).toBe(false)
    expect(ordinaryActive.classList.contains('border-neon-blue')).toBe(true)
    expect(ordinaryActive.classList.contains('text-white')).toBe(true)
    expect(ordinaryActive.classList.contains('text-neon-pink')).toBe(false)
    expect(ordinaryInactive.classList.contains('text-gray-400')).toBe(true)
    expect(ordinaryInactive.classList.contains('text-neon-pink')).toBe(false)

    act(() => {
      useTabStore.setState((state) => ({
        tabs: state.tabs.map((tab) => {
          if (tab.id === 'any-id') return { ...tab, name: 'Renamed' }
          if (tab.id === 'work') return { ...tab, name: '  TOP DECK  ' }
          return tab
        }),
      }))
    })

    const renamed = screen.getByRole('tab', { name: /Renamed/ })
    const renamedTopDeck = screen.getByRole('tab', { name: /TOP DECK/ })
    expect(renamed.classList.contains('text-neon-pink')).toBe(false)
    expect(renamed.classList.contains('after:bg-neon-pink')).toBe(false)
    expect(renamedTopDeck.getAttribute('aria-selected')).toBe('false')
    expect(renamedTopDeck.classList.contains('border-neon-pink')).toBe(true)
    expect(renamedTopDeck.classList.contains('text-neon-pink')).toBe(true)
  })

  it('shows an error when the server rejects a reorder', () => {
    useTabStore.setState({ error: 'Network unavailable' })
    render(<TabBar isAdmin={false} />)

    expect(screen.getByRole('alert').textContent).toContain('Network unavailable')
  })

  it('moves Top Deck to the far right with a real pointer drag', () => {
    const tabIds = ['top-deck', 'general', 'work', 'personal']
    useTabStore.setState({
      tabs: tabIds.map((id, sortOrder) => ({
        id,
        name: id === 'top-deck' ? 'Top Deck' : id,
        visibility: 'public',
        sortOrder,
        createdAt: `2025-01-0${sortOrder + 1}`,
      })),
    })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const tab = this.closest('[data-tab-id]')
      const index = Math.max(0, tabIds.indexOf(tab?.getAttribute('data-tab-id') ?? ''))
      const left = index * 120
      return {
        x: left,
        y: 0,
        left,
        top: 0,
        right: left + 100,
        bottom: 30,
        width: 100,
        height: 30,
        toJSON: () => ({}),
      } as DOMRect
    })

    render(<TabBar isAdmin />)
    const topDeck = screen.getByRole('tab', { name: /Top Deck/ })
    const handle = topDeck.querySelector('[title="Drag to reorder"]') as HTMLElement
    handle.setPointerCapture = vi.fn()
    handle.releasePointerCapture = vi.fn()
    handle.hasPointerCapture = vi.fn(() => true)

    const pointerEvent = (type: string, clientX: number, buttons: number) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX,
        clientY: 10,
        button: 0,
        buttons,
      })
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        isPrimary: { value: true },
      })
      return event
    }

    fireEvent(handle, pointerEvent('pointerdown', 10, 1))
    fireEvent(document, pointerEvent('pointermove', 130, 1))
    expect(topDeck.style.visibility).toBe('hidden')
    const previewName = screen.getAllByText('Top Deck').find((element) => !topDeck.contains(element))
    const dragPreview = previewName?.parentElement
    expect(dragPreview?.classList.contains('border-neon-pink')).toBe(true)
    expect(dragPreview?.classList.contains('text-neon-pink')).toBe(true)
    expect(dragPreview?.classList.contains('after:bg-neon-pink')).toBe(true)
    fireEvent(document, pointerEvent('pointermove', 250, 1))
    fireEvent(document, pointerEvent('pointermove', 370, 1))
    fireEvent(document, pointerEvent('pointerup', 370, 0))

    expect(reorderTabs).toHaveBeenCalledWith(['general', 'work', 'personal', 'top-deck'])
    expect(topDeck.classList.contains('text-neon-pink')).toBe(true)
    expect(topDeck.classList.contains('after:bg-neon-pink')).toBe(true)
  })
})
