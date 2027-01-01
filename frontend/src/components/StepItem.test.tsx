import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectCard } from './ProjectCard'
import { useProjectStore } from '../store/useProjectStore'
import { useTimerStore } from '../store/useTimerStore'
import type { Project, Step, StepNote } from '../types'

const api = vi.hoisted(() => ({
  createStepApi: vi.fn(),
  updateStep: vi.fn(),
  createStepNote: vi.fn(),
  updateStepNote: vi.fn(),
  deleteStepNote: vi.fn(),
}))

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>()
  return {
    ...actual,
    createStepApi: api.createStepApi,
    updateStep: api.updateStep,
    createStepNote: api.createStepNote,
    updateStepNote: api.updateStepNote,
    deleteStepNote: api.deleteStepNote,
  }
})

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve
    reject = promiseReject
  })
  return { promise, resolve, reject }
}

function makeStep(overrides: Partial<Step> = {}): Step {
  return {
    id: 'client-step',
    projectId: 'project-1',
    content: '',
    status: 'CLEAR',
    stepOrder: 0,
    dueDate: null,
    timerCount: 0,
    notes: [],
    attachments: [],
    createdAt: '2026-12-30T00:00:00.000Z',
    updatedAt: '2026-12-30T00:00:00.000Z',
    ...overrides,
  }
}

function makeProject(step: Step): Project {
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
    steps: [step],
  }
}

function ProjectCardHarness() {
  const project = useProjectStore((state) => state.projects[0])
  return <ProjectCard project={project} isAdmin isFront />
}

function enterStepContent(content: string) {
  const contentInput = screen.getByDisplayValue('')
  fireEvent.change(contentInput, { target: { value: content } })
  fireEvent.keyDown(contentInput, { key: 'Enter' })
}

function submitNote(content: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Show Step notes and attachments' }))
  fireEvent.change(screen.getByPlaceholderText('Add a Step note'), { target: { value: content } })
  fireEvent.click(screen.getByRole('button', { name: 'Add' }))
}

describe('Immediate Step note creation', () => {
  beforeEach(() => {
    useProjectStore.setState({
      projects: [makeProject(makeStep())],
      isAdmin: true,
      isLoading: false,
      error: null,
      pendingStepCreates: new Map(),
      _pendingCreateResolvers: new Map(),
      _clientStepIds: new Set(['client-step']),
      _stepIdMap: new Map(),
    })
    useTimerStore.setState({
      timers: new Map(),
      runningTimerId: null,
      projectTotals: new Map(),
      isLoading: false,
      loadProjectTotal: vi.fn().mockResolvedValue(undefined),
    })
    api.updateStep.mockResolvedValue({})
  })

  afterEach(() => {
    cleanup()
  })

  it('waits for the server Step ID and retains the draft until its one note is saved', async () => {
    const stepCreate = deferred<{ clientId: string; step: Step }>()
    const noteCreate = deferred<{ note: StepNote }>()
    api.createStepApi.mockReturnValue(stepCreate.promise)
    api.createStepNote.mockReturnValue(noteCreate.promise)
    render(<ProjectCardHarness />)

    enterStepContent('Ship the fix')
    expect(api.createStepApi).toHaveBeenCalledWith(expect.objectContaining({
      clientId: 'client-step',
      content: 'Ship the fix',
    }))
    submitNote('First note')

    expect(api.createStepNote).not.toHaveBeenCalled()

    await act(async () => {
      stepCreate.resolve({
        clientId: 'client-step',
        step: makeStep({ id: 'server-step', content: 'Ship the fix' }),
      })
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(api.createStepNote).toHaveBeenCalledExactlyOnceWith('server-step', 'First note')
    })
    expect((screen.getByPlaceholderText('Add a Step note') as HTMLInputElement).value).toBe('First note')

    const note: StepNote = {
      id: 'note-1',
      stepId: 'server-step',
      content: 'First note',
      createdAt: '2026-12-30T00:01:00.000Z',
      updatedAt: '2026-12-30T00:01:00.000Z',
    }
    await act(async () => {
      noteCreate.resolve({ note })
      await Promise.resolve()
    })

    await screen.findByText('First note')
    expect((screen.getByPlaceholderText('Add a Step note') as HTMLInputElement).value).toBe('')
    expect(useProjectStore.getState().projects[0].steps).toHaveLength(1)
    expect(useProjectStore.getState().projects[0].steps[0].id).toBe('server-step')
    expect(useProjectStore.getState().projects[0].steps[0].notes).toEqual([note])
    expect(api.createStepNote).toHaveBeenCalledExactlyOnceWith('server-step', 'First note')
  })

  it('keeps the draft and shows an actionable error when Step creation fails', async () => {
    const stepCreate = deferred<{ clientId: string; step: Step }>()
    api.createStepApi.mockReturnValue(stepCreate.promise)
    render(<ProjectCardHarness />)

    enterStepContent('Ship the fix')
    submitNote('Do not lose this note')
    expect(api.createStepNote).not.toHaveBeenCalled()

    await act(async () => {
      stepCreate.reject(new Error('Network unavailable'))
      await Promise.resolve()
    })

    await waitFor(() => {
      const error = screen.getAllByRole('alert')[0]
      expect(error.textContent).toContain('Step could not be created')
      expect(error.textContent).toContain('Edit and save the Step again')
    })
    expect((screen.getByPlaceholderText('Add a Step note') as HTMLInputElement).value).toBe('Do not lose this note')
    expect(api.createStepNote).not.toHaveBeenCalled()
  })
})
