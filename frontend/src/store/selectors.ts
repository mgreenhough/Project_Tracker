import type { Project } from '../types'
import { differenceInCalendarDays, parse } from 'date-fns'

export const activeProjectsSorted = (projects: Project[], activeTabId?: string | null): Project[] =>
  projects
    .filter((p) => !p.isArchived && !p.isDeleted && p.isPublic && (!activeTabId || p.tabId === activeTabId))
    .sort((a, b) => a.priorityIndex - b.priorityIndex)

export const archivedProjectsSorted = (projects: Project[], activeTabId?: string | null): Project[] =>
  projects
    .filter((p) => p.isArchived && !p.isDeleted && (!activeTabId || p.tabId === activeTabId))
    .sort((a, b) => a.priorityIndex - b.priorityIndex)

export type UrgencyLevel = 'high' | 'medium' | 'low'

export const urgencyLevel = (dueDate: string | null): UrgencyLevel | null => {
  if (!dueDate) return null
  const match = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(dueDate)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  let year = Number(match[3])
  year += year >= 70 ? 1900 : 2000
  const calendarDate = new Date(year, month - 1, day)
  if (
    calendarDate.getFullYear() !== year
    || calendarDate.getMonth() !== month - 1
    || calendarDate.getDate() !== day
  ) return null
  const parsed = parse(dueDate, 'dd/MM/yy', new Date())
  if (isNaN(parsed.getTime())) return null
  const days = differenceInCalendarDays(parsed, new Date())
  if (days <= 7) return 'high'
  if (days <= 14) return 'medium'
  return 'low'
}

export const projectUrgencyLevel = (project: Project): UrgencyLevel | null => {
  const levels = [
    urgencyLevel(project.dueDate),
    ...project.steps
      .filter((step) => step.status !== 'COMPLETE')
      .map((step) => urgencyLevel(step.dueDate)),
  ].filter((level): level is UrgencyLevel => level !== null)

  if (levels.includes('high')) return 'high'
  if (levels.includes('medium')) return 'medium'
  if (levels.includes('low')) return 'low'
  return null
}

export const urgencyColor = (level: UrgencyLevel | null): string => {
  switch (level) {
    case 'high':
      return 'text-neon-red'
    case 'medium':
      return 'text-neon-orange'
    case 'low':
      return 'text-neon-green'
    case null:
    default:
      return 'text-gray-500'
  }
}

export const urgencyBorderColor = (level: UrgencyLevel | null): string => {
  switch (level) {
    case 'high':
      return 'border-neon-red'
    case 'medium':
      return 'border-neon-orange'
    case 'low':
    default:
      return 'border-gray-700'
  }
}

export const urgencyBgColor = (level: UrgencyLevel | null): string => {
  switch (level) {
    case 'high':
      return 'bg-red-950/30'
    case 'medium':
      return 'bg-orange-950/30'
    case 'low':
    default:
      return ''
  }
}