import { memo, useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import type { DraggableAttributes } from '@dnd-kit/core'
import type { SyntheticListenerMap } from '@dnd-kit/core/dist/hooks/utilities'
import { StepItem } from './StepItem'
import { DueDateBadge } from './DueDateBadge'
import { DatePicker, isValidDueDate } from './DatePicker'
import { useProjectStore } from '../store/useProjectStore'
import { useTimerStore } from '../store/useTimerStore'
import { projectUrgencyLevel, urgencyBorderColor, urgencyBgColor } from '../store/selectors'
import type { Project } from '../types'

interface ProjectCardProps {
  project: Project
  isAdmin: boolean
  isArchived?: boolean
  isFront?: boolean
  isLeftmost?: boolean
  dragHandleProps?: {
    attributes: DraggableAttributes
    listeners: SyntheticListenerMap | undefined
  }
  onBringToFront?: () => void
}

function useDebounce<T extends (...args: never[]) => void>(fn: T, delay: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  return useCallback(
    (...args: Parameters<T>) => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => fn(...args), delay)
    },
    [fn, delay]
  )
}

export const ProjectCard = memo(function ProjectCard({ project, isAdmin, isArchived = false, isFront = false, isLeftmost = false, dragHandleProps, onBringToFront }: ProjectCardProps) {
  const reorderSteps = useProjectStore((s) => s.reorderSteps)
  const updateProject = useProjectStore((s) => s.updateProject)
  const addStep = useProjectStore((s) => s.addStep)
  const archiveProject = useProjectStore((s) => s.archiveProject)
  const dearchiveProject = useProjectStore((s) => s.dearchiveProject)
  const deleteProject = useProjectStore((s) => s.deleteProject)
  const steps = useMemo(() => [...project.steps].sort((a, b) => a.stepOrder - b.stepOrder), [project.steps])

  const projectTotal = useTimerStore((s) => s.projectTotals.get(project.id) || 0)
  const loadProjectTotal = useTimerStore((s) => s.loadProjectTotal)

  // Load project total when component mounts
  useEffect(() => {
    loadProjectTotal(project.id)
  }, [project.id, loadProjectTotal])

  const highestUrgency = useMemo(
    () => projectUrgencyLevel({ ...project, steps }),
    [project, steps]
  )

  // Format project total time
  const formattedProjectTotal = useMemo(() => {
    if (projectTotal === 0) return null
    const hours = Math.floor(projectTotal / 3600)
    const minutes = Math.floor((projectTotal % 3600) / 60)
    if (hours > 0) {
      return `⏱ ${hours}h ${minutes}m`
    }
    return `⏱ ${minutes}m`
  }, [projectTotal])

  const [editingTitle, setEditingTitle] = useState(false)
  const [titleValue, setTitleValue] = useState(project.title)
  const titleInputRef = useRef<HTMLInputElement>(null)

  const [editingDate, setEditingDate] = useState(false)
  const [dateValue, setDateValue] = useState(project.dueDate || '')

  const debouncedUpdateTitle = useDebounce((id: string, title: string) => {
    updateProject(id, { title })
  }, 500)

  useEffect(() => {
    setTitleValue(project.title)
  }, [project.title])

  useEffect(() => {
    // Only update from prop when not actively editing
    if (!editingDate) {
      setDateValue(project.dueDate || '')
    }
  }, [project.dueDate, editingDate])

  useEffect(() => {
    if (editingTitle && titleInputRef.current) {
      titleInputRef.current.focus()
      titleInputRef.current.select()
    }
  }, [editingTitle])

  const handleTitleConfirm = useCallback(() => {
    setEditingTitle(false)
    updateProject(project.id, { title: titleValue.trim() || project.title })
  }, [project.id, project.title, titleValue, updateProject])

  const handleTitleCancel = useCallback(() => {
    setEditingTitle(false)
    setTitleValue(project.title)
  }, [project.title])

  const handleTitleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleTitleConfirm()
    } else if (e.key === 'Escape') {
      handleTitleCancel()
    }
  }, [handleTitleConfirm, handleTitleCancel])

  const handleDateCancel = useCallback(() => {
    setEditingDate(false)
    setDateValue(project.dueDate || '')
  }, [project.dueDate])

  // Wrapper for actions that require project to be at front
  const requireFront = useCallback((action: () => void) => {
    return () => {
      if (!isFront && onBringToFront) {
        onBringToFront()
        return
      }
      action()
    }
  }, [isFront, onBringToFront])

  const handleAddStep = useCallback(() => {
    const nextOrder = steps.length > 0 ? Math.max(...steps.map((s) => s.stepOrder)) + 1 : 0
    addStep(project.id, {
      content: '',
      status: 'CLEAR',
      stepOrder: nextOrder,
      dueDate: null,
      timerCount: 0,
      notes: [],
      attachments: [],
    })
  }, [project.id, steps, addStep])

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const deleteButtonRef = useRef<HTMLButtonElement>(null)
  const deleteDialogRef = useRef<HTMLDivElement>(null)

  const handleDeleteClick = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    setIsDeleteDialogOpen(true)
  }, [])

  const handleDeleteCancel = useCallback(() => {
    setIsDeleteDialogOpen(false)
    deleteButtonRef.current?.focus()
  }, [])

  const handleDeleteDialogKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      handleDeleteCancel()
      return
    }

    if (event.key !== 'Tab') return

    const buttons = deleteDialogRef.current?.querySelectorAll('button')
    if (!buttons || buttons.length === 0) return

    const firstButton = buttons[0]
    const lastButton = buttons[buttons.length - 1]
    if (event.shiftKey && document.activeElement === firstButton) {
      event.preventDefault()
      lastButton.focus()
    } else if (!event.shiftKey && document.activeElement === lastButton) {
      event.preventDefault()
      firstButton.focus()
    }
  }, [handleDeleteCancel])

  const handleDeleteConfirm = useCallback(() => {
    setIsDeleteDialogOpen(false)
    void deleteProject(project.id)
  }, [deleteProject, project.id])

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 200,
        tolerance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event
    if (over && active.id !== over.id) {
      const oldIndex = steps.findIndex((s) => s.id === active.id)
      const newIndex = steps.findIndex((s) => s.id === over.id)
      const reordered = arrayMove(steps, oldIndex, newIndex)
      reorderSteps(project.id, reordered.map((s) => s.id)).catch((err) => {
        console.error('[ProjectCard] reorderSteps failed:', err)
      })
    }
  }, [steps, project.id, reorderSteps])

  const deleteButton = (
    <button
      ref={deleteButtonRef}
      type="button"
      onClick={handleDeleteClick}
      className="text-xs transition-colors px-3 py-2 rounded active:bg-white/5 ml-auto tap-active text-gray-500 active:text-neon-red"
      title="Delete project"
      aria-label="Delete project"
    >
      ×
    </button>
  )

  return (
    <>
      <div
        className={`
        relative w-[320px] rounded-xl pt-1 pr-4 pb-4 pl-4 flex flex-col gap-3
        border-2 transition-all duration-200 animate-fade-in
        ${
          isArchived
            ? 'bg-gray-900/40 border-neon-green/60 opacity-60 grayscale-[0.3]'
            : isFront || isLeftmost
              ? `bg-gray-950 ${urgencyBorderColor(highestUrgency)}`
              : `bg-gray-900/80 ${urgencyBorderColor(highestUrgency)} ${urgencyBgColor(highestUrgency)}`
        }
      `}
    >
      <div className="flex items-center gap-2">
        {isAdmin && dragHandleProps && (
          <button
            type="button"
            className="cursor-grab active:cursor-grabbing text-gray-500 active:text-gray-300 text-lg select-none w-11 h-11 flex items-center justify-center rounded active:bg-white/5 transition-colors touch-manipulation"
            style={{ touchAction: 'none' }}
            {...dragHandleProps.attributes}
            {...dragHandleProps.listeners}
            aria-label="Drag to reorder project"
          >
            ≡
          </button>
        )}
        {editingTitle && isAdmin ? (
          <input
            ref={titleInputRef}
            type="text"
            value={titleValue}
            onChange={(e) => {
              setTitleValue(e.target.value)
              if (e.target.value.trim()) {
                debouncedUpdateTitle(project.id, e.target.value)
              }
            }}
            onBlur={handleTitleConfirm}
            onKeyDown={handleTitleKeyDown}
            className="flex-1 bg-transparent border-b border-neon-blue text-white font-semibold outline-none min-w-0"
          />
        ) : (
          <h3
            className={`font-semibold truncate flex-1 cursor-pointer select-none ${
              isArchived ? 'text-gray-400' : 'text-white'
            } ${isAdmin ? 'active:text-neon-blue' : ''}`}
            onClick={() => isAdmin && setEditingTitle(true)}
          >
            {project.title}
          </h3>
        )}
        {/* Project total time display */}
        {formattedProjectTotal && (
          <span className="text-xs text-neon-blue font-mono whitespace-nowrap" title="Total time tracked">
            {formattedProjectTotal}
          </span>
        )}
      </div>

      {editingDate && isAdmin ? (
        <DatePicker
          value={dateValue}
          onChange={setDateValue}
          onConfirm={(confirmedValue) => {
            setEditingDate(false)
            const trimmed = (confirmedValue ?? dateValue).trim()
            if (trimmed === '' || isValidDueDate(trimmed)) {
              updateProject(project.id, { dueDate: trimmed || null })
            } else {
              setDateValue(project.dueDate || '')
            }
          }}
          onCancel={handleDateCancel}
          placeholder="dd/mm/yy"
        />
      ) : (
        <span
          className={`w-fit cursor-pointer ${isAdmin ? 'active:text-neon-blue' : ''}`}
          onClick={() => isAdmin && setEditingDate(true)}
        >
          <DueDateBadge dueDate={project.dueDate} />
        </span>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={steps.map((s) => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="flex flex-col gap-1 mt-1">
            {steps.map((step) => (
              <StepItem key={step.clientId ?? step.id} step={step} isAdmin={isAdmin} isProjectFront={isFront} onBringToFront={onBringToFront} />
            ))}
            {steps.length === 0 && (
              <span className="text-xs text-gray-600 italic py-1">No steps</span>
            )}
          </div>
        </SortableContext>
      </DndContext>

      {isAdmin && !isArchived && (
        <div className="flex items-center gap-2 mt-1">
          <button
            type="button"
            onClick={requireFront(handleAddStep)}
            className="text-xs text-gray-500 active:text-neon-green transition-colors px-3 py-2 rounded active:bg-white/5 tap-active"
            title="Add step"
          >
            + Step
          </button>
          <button
            type="button"
            onClick={requireFront(() => archiveProject(project.id))}
            className="text-xs text-gray-500 active:text-neon-orange transition-colors px-3 py-2 rounded active:bg-white/5 tap-active"
            title="Archive project"
          >
            Archive
          </button>
          {deleteButton}
        </div>
      )}
      {isAdmin && isArchived && (
        <div className="flex items-center gap-2 mt-1">
          <button
            type="button"
            onClick={requireFront(() => dearchiveProject(project.id))}
            className="text-xs text-gray-500 active:text-neon-green transition-colors px-3 py-2 rounded active:bg-white/5 tap-active"
            title="De-archive project"
          >
            De-archive
          </button>
          {deleteButton}
        </div>
      )}
      </div>
      {isDeleteDialogOpen && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in"
          onClick={(event) => event.stopPropagation()}
        >
          <div
            ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Delete ${project.title}`}
            onKeyDown={handleDeleteDialogKeyDown}
            className="bg-gray-900 border-2 border-neon-red rounded-xl p-6 max-w-md w-full mx-4 shadow-2xl animate-slide-in"
          >
            <h2 className="text-xl font-bold text-white mb-4">Delete Project?</h2>
            <p className="text-gray-300 mb-6">
              Are you sure you want to delete <strong className="text-white">{project.title}</strong>?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={handleDeleteCancel}
                className="px-4 py-2 bg-gray-800 text-gray-300 border border-gray-700 rounded-lg font-medium active:bg-gray-700 transition-colors tap-active"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-2 bg-neon-red/20 text-neon-red border border-neon-red/40 rounded-lg font-medium active:bg-neon-red/30 transition-colors tap-active"
              >
                Delete
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
})
