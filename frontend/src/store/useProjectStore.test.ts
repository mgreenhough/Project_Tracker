import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project } from '../types'

const api = vi.hoisted(() => ({
  fetchProjects: vi.fn(),
  createProject: vi.fn(),
  updateProjectApi: vi.fn(),
  deleteProjectApi: vi.fn(),
  createStepApi: vi.fn(),
  updateStep: vi.fn(),
  deleteStep: vi.fn(),
}))

vi.mock('../api', () => api)

import { useProjectStore } from './useProjectStore'

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'project-1',
    title: 'Due date project',
    description: null,
    priorityIndex: 0,
    isPublic: true,
    isArchived: false,
    isDeleted: false,
    dueDate: null,
    tabId: null,
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    steps: [],
    ...overrides,
  }
}

function makeStep(overrides: Partial<Project['steps'][number]> = {}) {
  return {
    id: 'step-1',
    projectId: 'project-1',
    content: 'Step',
    status: 'CLEAR' as const,
    stepOrder: 0,
    dueDate: null,
    timerCount: 0,
    notes: [],
    attachments: [],
    createdAt: '2025-01-01T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('Project due-date store', () => {
  beforeEach(() => {
    api.updateProjectApi.mockResolvedValue({ project: makeProject({ dueDate: '31/12/26' }) })
    api.deleteProjectApi.mockReset()
    useProjectStore.setState({
      projects: [makeProject()],
      isAdmin: true,
      isLoading: false,
      error: null,
    })
  })

  it('updates the visible due date immediately and persists the valid calendar value', () => {
    useProjectStore.getState().updateProject('project-1', { dueDate: '31/12/26' })

    expect(useProjectStore.getState().projects[0].dueDate).toBe('31/12/26')
    expect(api.updateProjectApi).toHaveBeenCalledWith('project-1', { dueDate: '31/12/26' })
  })

  it('clears the visible due date immediately', () => {
    useProjectStore.setState({
      projects: [makeProject({ dueDate: '31/12/26' })],
      isAdmin: true,
      isLoading: false,
      error: null,
    })

    useProjectStore.getState().updateProject('project-1', { dueDate: null })

    expect(useProjectStore.getState().projects[0].dueDate).toBeNull()
    expect(api.updateProjectApi).toHaveBeenCalledWith('project-1', { dueDate: null })
  })

  it('updates the visible Step due date immediately', () => {
    useProjectStore.setState({
      projects: [makeProject({ steps: [makeStep()] })],
      isAdmin: true,
      isLoading: false,
      error: null,
    })
    api.updateStep.mockResolvedValue({
      step: makeStep({ dueDate: '31/12/26' }),
    })

    useProjectStore.getState().updateStep('project-1', 'step-1', { dueDate: '31/12/26' })

    expect(useProjectStore.getState().projects[0].steps[0].dueDate).toBe('31/12/26')
  })

  it('removes a Project only after deletion succeeds', async () => {
    api.deleteProjectApi.mockResolvedValue(null)

    await useProjectStore.getState().deleteProject('project-1')

    expect(api.deleteProjectApi).toHaveBeenCalledWith('project-1')
    expect(useProjectStore.getState().projects).toHaveLength(0)
  })

  it('restores a Project when deletion fails', async () => {
    api.deleteProjectApi.mockRejectedValue(new Error('Delete failed'))

    await useProjectStore.getState().deleteProject('project-1')

    expect(useProjectStore.getState().projects).toEqual([makeProject()])
    expect(useProjectStore.getState().error).toBe('Delete failed')
  })

  it('updates and persists every priority after a Project reorder', async () => {
    useProjectStore.setState({
      projects: [
        makeProject({ id: 'first', priorityIndex: 0 }),
        makeProject({ id: 'second', priorityIndex: 1 }),
        makeProject({ id: 'third', priorityIndex: 2 }),
      ],
      isAdmin: true,
    })

    await useProjectStore.getState().reorderProjects(['third', 'first', 'second'])

    expect(useProjectStore.getState().projects.map((project) => project.id)).toEqual([
      'third',
      'first',
      'second',
    ])
    expect(useProjectStore.getState().projects.map((project) => project.priorityIndex)).toEqual([0, 1, 2])
    expect(api.updateProjectApi.mock.calls).toEqual([
      ['third', { priorityIndex: 0 }],
      ['first', { priorityIndex: 1 }],
      ['second', { priorityIndex: 2 }],
    ])
  })
})
