import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectCard } from './ProjectCard'
import { useProjectStore } from '../store/useProjectStore'
import { useTimerStore } from '../store/useTimerStore'
import type { Project } from '../types'

const api = vi.hoisted(() => ({
  deleteProjectApi: vi.fn(),
  fetchProjectTotalTime: vi.fn(),
}))

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>()
  return {
    ...actual,
    deleteProjectApi: api.deleteProjectApi,
    fetchProjectTotalTime: api.fetchProjectTotalTime,
  }
})

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'project-1',
    title: 'Project Tracker',
    description: null,
    priorityIndex: 0,
    isPublic: true,
    isArchived: false,
    isDeleted: false,
    dueDate: null,
    tabId: null,
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    steps: [],
    ...overrides,
  }
}

interface RenderCardOptions {
  isArchived?: boolean
  isFront?: boolean
  onBringToFront?: () => void
}

function renderCard({ isArchived = false, isFront = true, onBringToFront }: RenderCardOptions = {}) {
  function ProjectCardHarness() {
    const project = useProjectStore((state) => state.projects[0])
    if (!project) return <p>No active projects.</p>

    return (
      <ProjectCard
        project={project}
        isAdmin
        isArchived={isArchived}
        isFront={isFront}
        onBringToFront={onBringToFront}
      />
    )
  }

  return render(<ProjectCardHarness />)
}

function openDeleteDialog() {
  fireEvent.click(screen.getByRole('button', { name: 'Delete project' }))
  return screen.getByRole('dialog', { name: 'Delete Project Tracker' })
}

function confirmDelete() {
  fireEvent.click(within(openDeleteDialog()).getByRole('button', { name: 'Delete' }))
}

describe('Project deletion confirmation', () => {
  beforeEach(() => {
    useProjectStore.setState({
      projects: [makeProject()],
      isAdmin: true,
      isLoading: false,
      error: null,
    })
    useTimerStore.setState({ projectTotals: new Map() })
    api.deleteProjectApi.mockReset()
    api.fetchProjectTotalTime.mockReturnValue(new Promise(() => {}))
  })

  afterEach(() => {
    cleanup()
  })

  it('opens a dialog for the named Project and Cancel leaves it unchanged', () => {
    renderCard()

    const dialog = openDeleteDialog()
    expect(within(dialog).getByText('Project Tracker')).toBeTruthy()
    expect(api.deleteProjectApi).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('Project Tracker')).toBeTruthy()
    expect(api.deleteProjectApi).not.toHaveBeenCalled()
  })

  it('deletes the selected Project only after explicit confirmation', async () => {
    api.deleteProjectApi.mockResolvedValue(null)
    renderCard()

    confirmDelete()

    expect(await screen.findByText('No active projects.')).toBeTruthy()
    expect(api.deleteProjectApi).toHaveBeenCalledWith('project-1')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens the dialog immediately for a non-front Project', () => {
    renderCard({ isFront: false, onBringToFront: vi.fn() })

    expect(openDeleteDialog()).toBeTruthy()
    expect(api.deleteProjectApi).not.toHaveBeenCalled()
  })

  it('uses the same explicit confirmation for an archived Project', async () => {
    api.deleteProjectApi.mockResolvedValue(null)
    useProjectStore.setState({ projects: [makeProject({ isArchived: true })] })
    renderCard({ isArchived: true, isFront: false })

    confirmDelete()

    expect(await screen.findByText('No active projects.')).toBeTruthy()
    expect(api.deleteProjectApi).toHaveBeenCalledWith('project-1')
  })

  it('keeps Tab and Shift+Tab focus within the dialog', () => {
    renderCard()

    const dialog = openDeleteDialog()
    const cancelButton = within(dialog).getByRole('button', { name: 'Cancel' })
    const confirmButton = within(dialog).getByRole('button', { name: 'Delete' })

    confirmButton.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelButton)

    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(confirmButton)
  })

  it('cancels with Escape and restores focus to the Delete control', () => {
    renderCard()
    const deleteButton = screen.getByRole('button', { name: 'Delete project' })

    const dialog = openDeleteDialog()
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }))

    fireEvent.keyDown(dialog, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(deleteButton)
    expect(screen.getByText('Project Tracker')).toBeTruthy()
  })
})
