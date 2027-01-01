import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CheckInModal } from './CheckInModal'
import type { Timer } from '../types'

const timer: Timer = {
  id: 'timer-a',
  stepId: 'step-a',
  projectId: 'project-a',
  description: 'Release candidate',
  elapsedSeconds: 1830,
  isRunning: false,
  startedAt: null,
  checkInDisabled: false,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:32:00.000Z',
  projectTitle: 'Project Atlas',
  stepContent: 'Prepare the release',
}

describe('Check-in modal', () => {
  it('identifies the pending Project, Step, and Timer', () => {
    render(
      <CheckInModal
        isOpen
        timer={timer}
        formattedAwayTime="5s"
        onResume={vi.fn()}
        onSkip={vi.fn()}
      />
    )

    expect(screen.getByRole('dialog', {
      name: 'Check-in for Project Atlas · Prepare the release · Timer timer-a',
    })).toBeTruthy()
    expect(screen.getByText('Project Atlas')).toBeTruthy()
    expect(screen.getByText('Prepare the release')).toBeTruthy()
    expect(screen.getByText('Timer timer-a')).toBeTruthy()
    expect(screen.getByText('Release candidate')).toBeTruthy()
  })
})
