import { createElement, type ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const dragState = vi.hoisted(() => {
  let activeId: string | null = null
  const listeners = new Set<() => void>()
  return {
    get activeId() {
      return activeId
    },
    setActiveId(id: string | null) {
      activeId = id
      listeners.forEach((listener) => listener())
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    isDragging(id: string) {
      return activeId === id
    },
  }
})
const tabReorder = vi.hoisted(() => vi.fn())

vi.mock('@dnd-kit/core', async () => {
  const React = await import('react')

  return {
    DndContext: ({
      children,
      onDragStart,
      onDragOver,
      onDragEnd,
      onDragCancel,
    }: {
      children: ReactNode
      onDragStart: (event: { active: { id: string } }) => void
      onDragOver: (event: { active: { id: string }; over: { id: string } }) => void
      onDragEnd: (event: {
        active: { id: string }
        over: { id: string } | null
        collisions: Array<{ id: string; data: { projectDragSlot: number } }>
      }) => void
      onDragCancel?: (event: { active: { id: string }; over: null }) => void
    }) => {
      const active = { id: 'first' }
      const over = { id: 'second' }

      return React.createElement(
        React.Fragment,
        null,
        React.createElement('button', {
          'data-testid': 'simulate-drag-start',
          onClick: () => {
            dragState.setActiveId(active.id)
            onDragStart({ active })
          },
        }),
        React.createElement('button', {
          'data-testid': 'simulate-drag-over',
          onClick: () => onDragOver({ active, over }),
        }),
        React.createElement('button', {
          'data-testid': 'simulate-drag-over-source',
          onClick: () => onDragOver({ active, over: active }),
        }),
        React.createElement('button', {
          'data-testid': 'simulate-drag-end',
          onClick: () => {
            onDragEnd({
              active,
              over,
              collisions: [{ id: over.id, data: { projectDragSlot: 1 } }],
            })
            dragState.setActiveId(null)
          },
        }),
        React.createElement('button', {
          'data-testid': 'simulate-drag-end-outside',
          onClick: () => {
            onDragEnd({ active, over: null, collisions: [] })
            dragState.setActiveId(null)
          },
        }),
        React.createElement('button', {
          'data-testid': 'simulate-drag-end-on-source',
          onClick: () => {
            onDragEnd({
              active,
              over: active,
              collisions: [{ id: active.id, data: { projectDragSlot: 0 } }],
            })
            dragState.setActiveId(null)
          },
        }),
        React.createElement('button', {
          'data-testid': 'simulate-drag-cancel',
          onClick: () => {
            onDragCancel?.({ active, over: null })
            dragState.setActiveId(null)
          },
        }),
        children,
      )
    },
    DragOverlay: ({ children }: { children: ReactNode }) =>
      children ? createElement('div', { 'data-testid': 'drag-overlay' }, children) : null,
    useSensor: () => ({}),
    useSensors: () => [],
    KeyboardSensor: {},
    PointerSensor: {},
    TouchSensor: {},
    closestCenter: () => null,
  }
})

vi.mock('@dnd-kit/sortable', async () => {
  const React = await import('react')
  return {
    arrayMove: <T,>(items: T[], from: number, to: number) => {
      const reordered = [...items]
      reordered.splice(to, 0, reordered.splice(from, 1)[0])
      return reordered
    },
    SortableContext: ({ children }: { children: ReactNode }) => children,
    sortableKeyboardCoordinates: () => null,
    horizontalListSortingStrategy: {},
    verticalListSortingStrategy: {},
    useSortable: ({ id }: { id: string }) => ({
      attributes: {},
      listeners: {},
      setNodeRef: () => undefined,
      transform: null,
      transition: undefined,
      isDragging: React.useSyncExternalStore(dragState.subscribe, () => dragState.isDragging(id)),
    }),
  }
})

vi.mock('@dnd-kit/utilities', () => ({
  CSS: { Transform: { toString: () => undefined } },
}))

vi.mock('../store/useTabStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store/useTabStore')>()
  const state = {
    tabs: [
      { id: 'first', name: 'First', visibility: 'public' },
      { id: 'second', name: 'Second', visibility: 'private' },
    ],
    activeTabId: 'first',
    addTab: vi.fn(),
    removeTab: vi.fn(),
    setActiveTabId: vi.fn(),
    updateTabById: vi.fn(),
    reorderTabs: tabReorder,
  }
  return {
    ...actual,
    useTabStore: (selector: (value: typeof state) => unknown) => selector(state),
  }
})

vi.mock('./ProjectCard', () => ({
  ProjectCard: ({ project }: { project: { title: string } }) =>
    createElement('div', null, project.title),
}))

import { TabBar } from './TabBar'
import { ProjectStack } from './ProjectStack'
import type { Project } from '../types'

afterEach(() => {
  cleanup()
  dragState.setActiveId(null)
})

function getTileOrder(container: HTMLElement, selector: string, attribute: string) {
  return Array.from(container.querySelectorAll(selector)).map((tile) =>
    tile.getAttribute(attribute)
  )
}

describe('tile drag previews', () => {
  it('hides the Tab source card and renders a single preview while dragging', () => {
    const { container } = render(<TabBar isAdmin />)

    fireEvent.click(screen.getByTestId('simulate-drag-start'))

    const source = container.querySelector('[data-tab-id="first"]') as HTMLElement | null
    expect(source).not.toBeNull()
    expect(source?.style.visibility).toBe('hidden')
    expect(screen.getAllByTestId('drag-overlay')).toHaveLength(1)
  })

  it('hides the Project source card and renders a single preview while dragging', () => {
    const projects: Project[] = [
      {
        id: 'first',
        title: 'First Project',
        description: null,
        priorityIndex: 0,
        isPublic: false,
        isArchived: false,
        isDeleted: false,
        dueDate: null,
        tabId: null,
        createdAt: '',
        updatedAt: '',
        steps: [],
      },
      {
        id: 'second',
        title: 'Second Project',
        description: null,
        priorityIndex: 1,
        isPublic: false,
        isArchived: false,
        isDeleted: false,
        dueDate: null,
        tabId: null,
        createdAt: '',
        updatedAt: '',
        steps: [],
      },
    ]
    const { container } = render(
      <ProjectStack projects={projects} isAdmin onReorder={vi.fn()} />
    )

    fireEvent.click(screen.getByTestId('simulate-drag-start'))

    const source = container.querySelector('[data-project-id="first"]') as HTMLElement | null
    expect(source).not.toBeNull()
    expect(source?.style.visibility).toBe('hidden')
    expect(screen.getAllByTestId('drag-overlay')).toHaveLength(1)
  })

  it('restores the committed Tab order and removes its preview when cancelled', () => {
    const { container } = render(<TabBar isAdmin />)

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    expect(getTileOrder(container, '[data-tab-id]', 'data-tab-id')).toEqual(['second', 'first'])

    fireEvent.click(screen.getByTestId('simulate-drag-cancel'))

    expect(getTileOrder(container, '[data-tab-id]', 'data-tab-id')).toEqual(['first', 'second'])
    expect(screen.queryByTestId('drag-overlay')).toBeNull()
    expect(tabReorder).not.toHaveBeenCalled()
  })

  it('commits the final Tab order and removes its preview on drop', () => {
    const { container } = render(<TabBar isAdmin />)

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    fireEvent.click(screen.getByTestId('simulate-drag-end'))

    expect(getTileOrder(container, '[data-tab-id]', 'data-tab-id')).toEqual(['second', 'first'])
    expect(screen.queryByTestId('drag-overlay')).toBeNull()
    expect(tabReorder).toHaveBeenCalledWith(['second', 'first'])
  })

  it('does not commit a Tab reorder when returned to its original position', () => {
    const { container } = render(<TabBar isAdmin />)

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    fireEvent.click(screen.getByTestId('simulate-drag-end'))

    expect(getTileOrder(container, '[data-tab-id]', 'data-tab-id')).toEqual(['first', 'second'])
    expect(tabReorder).not.toHaveBeenCalled()
    expect(screen.queryByTestId('drag-overlay')).toBeNull()
  })

  it('commits the previewed Tab order when the drag ends without a final target', () => {
    const { container } = render(<TabBar isAdmin />)

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    fireEvent.click(screen.getByTestId('simulate-drag-end-outside'))

    expect(getTileOrder(container, '[data-tab-id]', 'data-tab-id')).toEqual(['second', 'first'])
    expect(screen.queryByTestId('drag-overlay')).toBeNull()
    expect(tabReorder).toHaveBeenCalledWith(['second', 'first'])
  })

  it('restores the committed Project order and removes its preview when cancelled', () => {
    const onReorder = vi.fn()
    const projects = projectFixtures()
    const { container } = render(
      <ProjectStack projects={projects} isAdmin onReorder={onReorder} />
    )

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    expect(getTileOrder(container, '[data-project-id]', 'data-project-id')).toEqual(['second', 'first'])

    fireEvent.click(screen.getByTestId('simulate-drag-cancel'))

    expect(getTileOrder(container, '[data-project-id]', 'data-project-id')).toEqual(['first', 'second'])
    expect(screen.queryByTestId('drag-overlay')).toBeNull()
    expect(onReorder).not.toHaveBeenCalled()
  })

  it('commits the final Project order and removes its preview on drop', () => {
    const onReorder = vi.fn()
    const projects = projectFixtures()
    const { container } = render(
      <ProjectStack projects={projects} isAdmin onReorder={onReorder} />
    )

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    fireEvent.click(screen.getByTestId('simulate-drag-end'))

    expect(getTileOrder(container, '[data-project-id]', 'data-project-id')).toEqual(['second', 'first'])
    expect(screen.queryByTestId('drag-overlay')).toBeNull()
    expect(onReorder).toHaveBeenCalledWith(['second', 'first'])
  })

  it('commits the final collision slot rather than an earlier Project preview', () => {
    const onReorder = vi.fn()
    const { container } = render(
      <ProjectStack projects={projectFixtures()} isAdmin onReorder={onReorder} />
    )

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    expect(getTileOrder(container, '[data-project-id]', 'data-project-id')).toEqual(['second', 'first'])

    fireEvent.click(screen.getByTestId('simulate-drag-end-on-source'))

    expect(getTileOrder(container, '[data-project-id]', 'data-project-id')).toEqual(['first', 'second'])
    expect(onReorder).not.toHaveBeenCalled()
  })

  it('does not commit a Project reorder when returned to its original position', () => {
    const onReorder = vi.fn()
    const { container } = render(
      <ProjectStack projects={projectFixtures()} isAdmin onReorder={onReorder} />
    )

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    fireEvent.click(screen.getByTestId('simulate-drag-over-source'))
    fireEvent.click(screen.getByTestId('simulate-drag-end-on-source'))

    expect(getTileOrder(container, '[data-project-id]', 'data-project-id')).toEqual(['first', 'second'])
    expect(onReorder).not.toHaveBeenCalled()
    expect(screen.queryByTestId('drag-overlay')).toBeNull()
  })

  it('restores the committed Project order when dropped outside the list', () => {
    const onReorder = vi.fn()
    const { container } = render(
      <ProjectStack projects={projectFixtures()} isAdmin onReorder={onReorder} />
    )

    fireEvent.click(screen.getByTestId('simulate-drag-start'))
    fireEvent.click(screen.getByTestId('simulate-drag-over'))
    fireEvent.click(screen.getByTestId('simulate-drag-end-outside'))

    expect(getTileOrder(container, '[data-project-id]', 'data-project-id')).toEqual(['first', 'second'])
    expect(screen.queryByTestId('drag-overlay')).toBeNull()
    expect(onReorder).not.toHaveBeenCalled()
  })
})

function projectFixtures(): Project[] {
  return ['first', 'second'].map((id, priorityIndex) => ({
    id,
    title: `${id} Project`,
    description: null,
    priorityIndex,
    isPublic: false,
    isArchived: false,
    isDeleted: false,
    dueDate: null,
    tabId: null,
    createdAt: '',
    updatedAt: '',
    steps: [],
  }))
}
