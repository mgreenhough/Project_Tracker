import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Project, Step } from '../types'
import { projectUrgencyLevel, urgencyColor, urgencyLevel } from './selectors'

function makeStep(overrides: Partial<Step> = {}): Step {
  return {
    id: 'step-1',
    projectId: 'project-1',
    content: 'Step',
    status: 'CLEAR',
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

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'project-1',
    title: 'Project',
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

describe('shared due-date urgency', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 10))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('uses the same overdue, soon, and future thresholds for Projects and Steps', () => {
    expect(urgencyLevel('09/01/26')).toBe('high')
    expect(urgencyLevel('17/01/26')).toBe('high')
    expect(urgencyLevel('24/01/26')).toBe('medium')
    expect(urgencyLevel('25/01/26')).toBe('low')
  })

  it('does not give invalid dates an urgency state or color', () => {
    expect(urgencyLevel('31/02/26')).toBeNull()
    expect(urgencyLevel('tomorrow')).toBeNull()
    expect(urgencyColor(null)).toBe('text-gray-500')
  })

  it('uses unfinished Step urgency for a Project and ignores COMPLETE Steps', () => {
    const project = makeProject({
      dueDate: '25/01/26',
      steps: [
        makeStep({ id: 'complete', status: 'COMPLETE', dueDate: '09/01/26' }),
        makeStep({ id: 'unfinished', status: 'CLEAR', dueDate: '24/01/26' }),
      ],
    })

    expect(projectUrgencyLevel(project)).toBe('medium')
  })

  it('ignores invalid unfinished Step dates and invalid Project dates', () => {
    const project = makeProject({
      dueDate: '31/02/26',
      steps: [makeStep({ dueDate: 'tomorrow' })],
    })

    expect(projectUrgencyLevel(project)).toBeNull()
  })
})
