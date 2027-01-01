import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import type { Project } from '../types'

vi.mock('./ProjectCard', () => ({
  ProjectCard: ({
    project,
    dragHandleProps,
  }: {
    project: Project
    dragHandleProps?: {
      attributes: Record<string, unknown>
      listeners: Record<string, unknown>
    }
  }) =>
    createElement(
      'div',
      { 'data-project-content': project.id },
      dragHandleProps
        ? createElement('button', {
            ...dragHandleProps.attributes,
            ...dragHandleProps.listeners,
            'aria-label': 'Drag to reorder project',
          })
        : null,
      project.title
    ),
}))

import { ProjectStack } from './ProjectStack'

interface TestRect {
  left: number
  top: number
  width: number
  height: number
}

const defaultProjectRects: Record<string, TestRect> = {
  first: { left: 0, top: 0, width: 320, height: 400 },
  second: { left: 200, top: 52, width: 320, height: 100 },
  third: { left: 400, top: 104, width: 320, height: 100 },
}
const projectRects: Record<string, TestRect> = {}
const stackRect: TestRect = { left: 0, top: 0, width: 800, height: 520 }
let draggedProjectId: string | null = null

function domRect({ left, top, width, height }: TestRect): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  } as DOMRect
}

function pointerEvent(type: string, clientX: number, clientY: number, buttons: number) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
    button: 0,
    buttons,
  })
  Object.defineProperties(event, {
    pointerId: { value: 1 },
    isPrimary: { value: true },
  })
  return event
}

function projects(): Project[] {
  return ['first', 'second', 'third'].map((id, priorityIndex) => ({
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

function renderStack(activeId = 'first', onReorder = vi.fn()) {
  const view = render(<ProjectStack projects={projects()} isAdmin onReorder={onReorder} />)
  const handle = view.container.querySelector(
    `[data-project-id="${activeId}"] [aria-label="Drag to reorder project"]`
  ) as HTMLElement
  handle.setPointerCapture = vi.fn()
  handle.releasePointerCapture = vi.fn()
  handle.hasPointerCapture = vi.fn(() => true)
  return { ...view, handle, onReorder }
}

function startDrag(handle: HTMLElement, projectId: string, clientX: number, clientY: number) {
  fireEvent(handle, pointerEvent('pointerdown', clientX, clientY, 1))
  draggedProjectId = projectId
  fireEvent(document, pointerEvent('pointermove', clientX + 10, clientY, 1))
}

function moveDrag(clientX: number, clientY: number) {
  fireEvent(document, pointerEvent('pointermove', clientX, clientY, 1))
}

function dropDrag(clientX: number, clientY: number) {
  fireEvent(document, pointerEvent('pointerup', clientX, clientY, 0))
}

function order(container: HTMLElement) {
  return Array.from(container.querySelectorAll('[data-project-id]')).map((element) =>
    element.getAttribute('data-project-id')
  )
}

describe('ProjectStack horizontal drag placement', () => {
  beforeEach(() => {
    draggedProjectId = null
    for (const [id, rect] of Object.entries(defaultProjectRects)) {
      projectRects[id] = { ...rect }
    }
    localStorage.clear()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const projectId = this.getAttribute('data-project-id')
      if (projectId && projectRects[projectId]) return domRect(projectRects[projectId])
      if (this.classList.contains('scrollbar-thin')) return domRect(stackRect)
      if (draggedProjectId && this.classList.contains('flex-shrink-0') && !this.hasAttribute('data-project-card')) {
        return domRect(projectRects[draggedProjectId])
      }
      return domRect({ left: 0, top: 0, width: 0, height: 0 })
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('keeps the grab offset and commits the slot selected by the visible left border', () => {
    const { container, handle, onReorder } = renderStack()

    startDrag(handle, 'first', 40, 30)
    moveDrag(300, 430)

    expect(order(container)).toEqual(['second', 'first', 'third'])

    const source = container.querySelector('[data-project-id="first"]') as HTMLElement
    const previewContent = Array.from(container.querySelectorAll('[data-project-content="first"]')).find(
      (element) => !source.contains(element)
    ) as HTMLElement
    const overlayContent = previewContent.parentElement as HTMLElement
    const positionedOverlay = overlayContent.parentElement as HTMLElement
    expect(overlayContent.style.transform).toBe('')
    expect(overlayContent.style.marginLeft).toBe('')
    expect(overlayContent.style.marginTop).toBe('')
    expect(positionedOverlay.style.transform).toContain('translate3d(260px, 400px')

    dropDrag(300, 430)

    expect(onReorder).toHaveBeenCalledWith(['second', 'first', 'third'])
    expect(order(container)).toEqual(['second', 'first', 'third'])
  })

  it('retains the drag-start slot on an exact tie inside the horizontal ambiguity band', () => {
    projectRects.second.left = 0
    projectRects.third.left = 0
    const { container, handle, onReorder } = renderStack()

    startDrag(handle, 'first', 40, 30)
    moveDrag(44, 82)

    expect(order(container)).toEqual(['first', 'second', 'third'])

    dropDrag(44, 82)

    expect(onReorder).not.toHaveBeenCalled()
    expect(order(container)).toEqual(['first', 'second', 'third'])
  })

  it('uses top edges to select a slot when horizontal positions are indistinguishable', () => {
    projectRects.second.left = 0
    projectRects.third.left = 0
    const { container, handle, onReorder } = renderStack()

    startDrag(handle, 'first', 40, 30)
    moveDrag(44, 100)

    expect(order(container)).toEqual(['second', 'first', 'third'])

    dropDrag(44, 100)

    expect(onReorder).toHaveBeenCalledWith(['second', 'first', 'third'])
  })

  it.each(['first', 'second', 'third'])(
    'retains the %s Project slot at full overlap without vertical movement',
    (activeId) => {
      projectRects.first = { left: 0, top: 104, width: 320, height: 400 }
      projectRects.second = { left: 0, top: 52, width: 320, height: 100 }
      projectRects.third = { left: 0, top: 0, width: 320, height: 100 }
      const { container, handle, onReorder } = renderStack(activeId)
      const clientY = projectRects[activeId].top + 26

      startDrag(handle, activeId, 40, clientY)
      moveDrag(44, clientY)

      expect(order(container)).toEqual(['first', 'second', 'third'])

      dropDrag(44, clientY)

      expect(onReorder).not.toHaveBeenCalled()
      expect(order(container)).toEqual(['first', 'second', 'third'])
    }
  )

  it('restores the original order when dropped outside the stack', () => {
    const { container, handle, onReorder } = renderStack()

    startDrag(handle, 'first', 40, 30)
    moveDrag(300, 430)
    expect(order(container)).toEqual(['second', 'first', 'third'])

    moveDrag(850, 430)
    dropDrag(850, 430)

    expect(onReorder).not.toHaveBeenCalled()
    expect(order(container)).toEqual(['first', 'second', 'third'])
  })

  it('keeps using drag-start target geometry after the placeholder moves', () => {
    const { container, handle, onReorder } = renderStack()

    startDrag(handle, 'first', 40, 30)
    moveDrag(300, 430)
    expect(order(container)).toEqual(['second', 'first', 'third'])

    projectRects.second.left = 1000
    projectRects.third.left = 1200
    moveDrag(301, 430)
    dropDrag(301, 430)

    expect(onReorder).toHaveBeenCalledWith(['second', 'first', 'third'])
  })

  it('allows a dragged Project to be inserted at the right boundary', () => {
    const { container, handle, onReorder } = renderStack()

    startDrag(handle, 'first', 40, 30)
    moveDrag(750, 100)
    dropDrag(750, 100)

    expect(onReorder).toHaveBeenCalledWith(['second', 'third', 'first'])
    expect(order(container)).toEqual(['second', 'third', 'first'])
  })

  it('allows a dragged Project to be inserted when its handle crosses the left boundary', () => {
    const { container, handle, onReorder } = renderStack('third')

    startDrag(handle, 'third', 460, 130)
    moveDrag(-10, 130)
    dropDrag(-10, 130)

    expect(onReorder).toHaveBeenCalledWith(['third', 'first', 'second'])
    expect(order(container)).toEqual(['third', 'first', 'second'])
  })
})
