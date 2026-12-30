import { memo, useState, useRef, useEffect, useCallback } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useProjectStore } from '../store/useProjectStore'
import { useTimerStore } from '../store/useTimerStore'
import { DueDateBadge } from './DueDateBadge'
import { DatePicker, isValidDueDate } from './DatePicker'
import { TimerList } from './TimerList'
import type { Step } from '../types'
import {
  createStepNote,
  updateStepNote,
  deleteStepNote,
  createStepAttachment,
  updateStepAttachment,
  deleteStepAttachment,
} from '../api'

interface StepItemProps {
  step: Step
  isAdmin: boolean
  isProjectFront?: boolean
  onBringToFront?: () => void
}

const statusConfig = {
  CLEAR: {
    icon: '☐',
    className: 'text-gray-500',
    label: 'Clear',
  },
  HOLD_POINT: {
    icon: '◐',
    className: 'text-neon-orange',
    label: 'Hold point',
  },
  DECISION_POINT: {
    icon: '◈',
    className: 'text-neon-red',
    label: 'Decision point',
  },
  COMPLETE: {
    icon: '☑',
    className: 'text-neon-green',
    label: 'Complete',
  },
}

export const StepItem = memo(function StepItem({ step, isAdmin, isProjectFront = true, onBringToFront }: StepItemProps) {
  const cycleStepStatus = useProjectStore((s) => s.cycleStepStatus)
  const resolveStepId = useProjectStore((s) => s.resolveStepId)
  const updateStep = useProjectStore((s) => s.updateStep)
  const deleteStep = useProjectStore((s) => s.deleteStep)
  const runningTimerId = useTimerStore((s) => s.runningTimerId)
  const config = statusConfig[step.status]

  const [editingContent, setEditingContent] = useState(false)
  const [contentValue, setContentValue] = useState(step.content)
  const contentInputRef = useRef<HTMLInputElement>(null)
  const hasAutoEnteredEdit = useRef(false)

  const [editingDate, setEditingDate] = useState(false)
  const [dateValue, setDateValue] = useState(step.dueDate || '')

  const [showTimers, setShowTimers] = useState(false)
  const [showMetadata, setShowMetadata] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [attachmentLabel, setAttachmentLabel] = useState('')
  const [attachmentLocation, setAttachmentLocation] = useState('')
  const [editingAttachmentId, setEditingAttachmentId] = useState<string | null>(null)
  const [attachmentError, setAttachmentError] = useState('')

  useEffect(() => {
    setContentValue(step.content)
  }, [step.content])

  useEffect(() => {
    // Only update from prop when not actively editing
    if (!editingDate) {
      setDateValue(step.dueDate || '')
    }
  }, [step.dueDate, editingDate])

  useEffect(() => {
    if (editingContent && contentInputRef.current) {
      contentInputRef.current.focus()
      // Only select text for new empty steps, not when re-entering edit mode
      if (contentValue === '') {
        contentInputRef.current.select()
      }
    }
  }, [editingContent, contentValue])

  // Auto-enter edit mode for new empty steps (only once)
  useEffect(() => {
    if (isAdmin && step.content === '' && !editingContent && !hasAutoEnteredEdit.current) {
      hasAutoEnteredEdit.current = true
      setEditingContent(true)
    }
    // Reset flag when step gets content
    if (step.content !== '') {
      hasAutoEnteredEdit.current = false
    }
  }, [isAdmin, step.content, editingContent])

  const handleContentConfirm = useCallback(() => {
    const trimmed = contentValue.trim()
    if (trimmed === '' && step.content === '') {
      // If both current and new content are empty, delete the step
      deleteStep(step.projectId, step.id)
    } else {
      setEditingContent(false)
      // Only update if content actually changed
      if (trimmed !== step.content) {
        updateStep(step.projectId, step.id, { content: trimmed })
      }
    }
  }, [step.projectId, step.id, step.content, contentValue, updateStep, deleteStep])

  const handleContentCancel = useCallback(() => {
    setEditingContent(false)
    setContentValue(step.content)
  }, [step.content])

  const handleContentKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleContentConfirm()
    } else if (e.key === 'Escape') {
      handleContentCancel()
    }
  }, [handleContentConfirm, handleContentCancel])

  const handleDateConfirm = useCallback((confirmedValue?: string) => {
    setEditingDate(false)
    const valueToUse = confirmedValue !== undefined ? confirmedValue : dateValue
    const trimmed = valueToUse.trim()
    if (trimmed === '' || isValidDueDate(trimmed)) {
      updateStep(step.projectId, step.id, { dueDate: trimmed || null })
    } else {
      setDateValue(step.dueDate || '')
    }
  }, [step.projectId, step.id, step.dueDate, dateValue, updateStep])

  const handleDateCancel = useCallback(() => {
    setEditingDate(false)
    setDateValue(step.dueDate || '')
  }, [step.dueDate])

  const handleStatusClick = useCallback(() => {
    if (!isAdmin) return
    if (!isProjectFront && onBringToFront) {
      onBringToFront()
      return
    }
    cycleStepStatus(step.projectId, step.id)
  }, [isAdmin, isProjectFront, onBringToFront, cycleStepStatus, step.projectId, step.id])

  const handleContentInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    const capitalized = value.length === 1 ? value.toUpperCase() : value
    setContentValue(capitalized)
  }, [])

  const handleContentSpanClick = useCallback(() => {
    if (!isAdmin) return
    if (!isProjectFront && onBringToFront) {
      onBringToFront()
      return
    }
    setEditingContent(true)
  }, [isAdmin, isProjectFront, onBringToFront])

  const handleDateSpanClick = useCallback(() => {
    if (!isAdmin) return
    if (!isProjectFront && onBringToFront) {
      onBringToFront()
      return
    }
    setEditingDate(true)
  }, [isAdmin, isProjectFront, onBringToFront])

  const handleDeleteClick = useCallback(() => {
    if (!isProjectFront && onBringToFront) {
      onBringToFront()
      return
    }
    deleteStep(step.projectId, step.id)
  }, [isProjectFront, onBringToFront, deleteStep, step.projectId, step.id])

  const handleClockClick = useCallback(() => {
    if (!isProjectFront && onBringToFront) {
      onBringToFront()
      return
    }
    setShowTimers((prev) => !prev)
  }, [isProjectFront, onBringToFront])

  const saveNote = useCallback(async () => {
    const content = noteDraft.trim()
    if (!content) return
    try {
      if (editingNoteId) {
        const data = await updateStepNote(step.id, editingNoteId, content)
        updateStep(step.projectId, step.id, {
          notes: step.notes.map((note) => note.id === editingNoteId ? data.note : note),
        } as any)
      } else {
        const resolvedStepId = await resolveStepId(step.id)
        const data = await createStepNote(resolvedStepId, content)
        const currentStep = useProjectStore.getState().projects
          .find((project) => project.id === step.projectId)?.steps
          .find((current) => current.id === resolvedStepId)
        updateStep(step.projectId, resolvedStepId, {
          notes: [...(currentStep?.notes ?? step.notes), data.note],
        } as any)
      }
      setNoteDraft('')
      setEditingNoteId(null)
    } catch (err: any) {
      setAttachmentError(err.message || 'Unable to save Step note')
    }
  }, [noteDraft, editingNoteId, step, resolveStepId, updateStep])

  const removeNote = useCallback(async (noteId: string) => {
    await deleteStepNote(step.id, noteId)
    updateStep(step.projectId, step.id, { notes: step.notes.filter((note) => note.id !== noteId) } as any)
  }, [step, updateStep])

  const saveAttachment = useCallback(async () => {
    const label = attachmentLabel.trim()
    const location = attachmentLocation.trim()
    if (!label || !location) {
      setAttachmentError('Enter both an attachment label and location')
      return
    }
    try {
      if (editingAttachmentId) {
        const data = await updateStepAttachment(step.id, editingAttachmentId, label, location)
        updateStep(step.projectId, step.id, {
          attachments: step.attachments.map((attachment) => attachment.id === editingAttachmentId ? data.attachment : attachment),
        } as any)
      } else {
        const data = await createStepAttachment(step.id, label, location)
        updateStep(step.projectId, step.id, { attachments: [...step.attachments, data.attachment] } as any)
      }
      setAttachmentLabel('')
      setAttachmentLocation('')
      setEditingAttachmentId(null)
      setAttachmentError('')
    } catch (err: any) {
      setAttachmentError(err.message || 'Invalid attachment value')
    }
  }, [attachmentLabel, attachmentLocation, editingAttachmentId, step, updateStep])

  const removeAttachment = useCallback(async (attachmentId: string) => {
    await deleteStepAttachment(step.id, attachmentId)
    updateStep(step.projectId, step.id, {
      attachments: step.attachments.filter((attachment) => attachment.id !== attachmentId),
    } as any)
  }, [step, updateStep])

  const handleAttachmentDrop = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const droppedFile = event.dataTransfer.files?.[0]
    if (droppedFile) {
      setAttachmentLabel((current) => current || droppedFile.name)
      setAttachmentLocation(`file:///${droppedFile.name}`)
      setAttachmentError('')
      return
    }
    const droppedLocation = event.dataTransfer.getData('text/uri-list')
      || event.dataTransfer.getData('text/plain')
    if (droppedLocation) setAttachmentLocation(droppedLocation.trim())
  }, [])

  // Get timer status - use selector to subscribe to changes for running timers
  const stepTimers = useTimerStore((state) => state.timers.get(step.id))
  // Use step.timerCount from server for initial indicator, supplement with store for real-time accuracy
  const hasTimersFromServer = (step.timerCount ?? 0) > 0
  const hasTimersFromStore = stepTimers && stepTimers.length > 0
  const hasTimers = hasTimersFromServer || hasTimersFromStore
  const hasRunningTimer = stepTimers ? stepTimers.some((t) => t.isRunning || t.id === runningTimerId) : false

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: step.id, disabled: !isAdmin })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div className="flex flex-col">
      {/* Main step row */}
      <div
        ref={setNodeRef}
        style={style}
        className="flex items-center gap-2 text-sm group animate-fade-in"
      >
        {isAdmin && (
          <button
            type="button"
            className="cursor-grab active:cursor-grabbing text-gray-600 active:text-gray-400 text-xs select-none w-8 h-10 flex items-center justify-center rounded active:bg-white/5 transition-colors touch-manipulation"
            {...attributes}
            {...listeners}
            aria-label="Drag to reorder step"
          >
            ≡
          </button>
        )}
        <button
          className="w-10 h-10 flex items-center justify-center text-lg select-none rounded active:bg-white/5 transition-colors shrink-0"
          onClick={handleStatusClick}
          disabled={!isAdmin}
          title={config.label}
          aria-label={`Step status: ${config.label}`}
        >
          <span className={config.className}>{config.icon}</span>
        </button>

        {editingContent && isAdmin ? (
          <input
            ref={contentInputRef}
            type="text"
            autoCapitalize="sentences"
            value={contentValue}
            onChange={handleContentInputChange}
            onBlur={handleContentConfirm}
            onKeyDown={handleContentKeyDown}
            className="flex-1 bg-transparent border-b border-neon-blue text-gray-200 outline-none min-w-0"
          />
        ) : (
          <span
            className={`flex-1 break-words cursor-pointer ${
              step.status === 'COMPLETE' ? 'line-through opacity-40' : step.status === 'DECISION_POINT' ? 'text-neon-red' : 'text-gray-200'
            } ${isAdmin ? 'active:text-neon-blue' : ''}`}
            onClick={handleContentSpanClick}
          >
            {step.content}
          </span>
        )}

        {editingDate && isAdmin ? (
          <DatePicker
            value={dateValue}
            onChange={setDateValue}
            onConfirm={handleDateConfirm}
            onCancel={handleDateCancel}
          />
        ) : (
          <span
            className={`cursor-pointer ${isAdmin ? 'active:text-neon-blue' : ''}`}
            onClick={handleDateSpanClick}
          >
            <DueDateBadge dueDate={step.dueDate} label="" />
          </span>
        )}

        {/* Clock icon for timers */}
        <button
          type="button"
          onClick={handleClockClick}
          className={`w-8 h-8 flex items-center justify-center rounded active:bg-white/5 transition-colors relative ${
            showTimers ? 'text-neon-blue' : hasRunningTimer ? 'text-neon-green animate-pulse' : hasTimers ? 'text-gray-400' : 'text-gray-600'
          } hover:text-neon-blue`}
          title={showTimers ? 'Hide timers' : 'Show timers'}
        >
          ⏱
          {hasTimers && !hasRunningTimer && !showTimers && (
            <span className="absolute top-1 right-1 w-1.5 h-1.5 bg-gray-500 rounded-full" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowMetadata((prev) => !prev)}
          className={`w-8 h-8 flex items-center justify-center rounded text-xs transition-colors ${
            showMetadata ? 'text-neon-blue' : 'text-gray-600'
          } hover:text-neon-blue`}
          title={showMetadata ? 'Hide Step notes and attachments' : 'Show Step notes and attachments'}
          aria-label={showMetadata ? 'Hide Step notes and attachments' : 'Show Step notes and attachments'}
        >
          ≡
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={handleDeleteClick}
            className="transition-colors w-8 h-8 flex items-center justify-center rounded active:bg-white/5 tap-active text-gray-600 active:text-neon-red"
            title="Delete step"
            aria-label="Delete step"
          >
            ×
          </button>
        )}
      </div>

      {showMetadata && (
        <div className="ml-12 mr-2 mt-2 mb-3 rounded border border-white/10 bg-black/20 p-3 text-xs">
          {attachmentError && <div className="mb-2 text-neon-red" role="alert">{attachmentError}</div>}
          <div className="mb-3">
            <div className="mb-1 font-semibold text-gray-300">Notes</div>
            {(step.notes ?? []).length === 0 ? (
              <div className="text-gray-500">No Step notes yet.</div>
            ) : (
              (step.notes ?? []).map((note) => (
                <div key={note.id} className="mb-2 flex items-start gap-2">
                  {editingNoteId === note.id ? (
                    <input
                      value={noteDraft}
                      onChange={(event) => setNoteDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') void saveNote()
                        if (event.key === 'Escape') {
                          setEditingNoteId(null)
                          setNoteDraft('')
                        }
                      }}
                      className="min-w-0 flex-1 border-b border-neon-blue bg-transparent text-gray-200 outline-none"
                    />
                  ) : (
                    <span className="flex-1 break-words text-gray-200">{note.content}</span>
                  )}
                  {isAdmin && (
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (editingNoteId === note.id) void saveNote()
                          else {
                            setEditingNoteId(note.id)
                            setNoteDraft(note.content)
                          }
                        }}
                        className="text-gray-500 hover:text-neon-blue"
                      >
                        {editingNoteId === note.id ? 'Save' : 'Edit'}
                      </button>
                      <button type="button" onClick={() => void removeNote(note.id)} className="text-gray-500 hover:text-neon-red">
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
            {isAdmin && editingNoteId === null && (
              <div className="mt-2 flex gap-2">
                <input
                  value={noteDraft}
                  onChange={(event) => setNoteDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void saveNote()
                  }}
                  placeholder="Add a Step note"
                  className="min-w-0 flex-1 border-b border-gray-700 bg-transparent px-1 py-1 text-gray-200 outline-none focus:border-neon-blue"
                />
                <button type="button" onClick={() => void saveNote()} className="text-neon-blue">
                  Add
                </button>
              </div>
            )}
          </div>

          <div
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleAttachmentDrop}
          >
            <div className="mb-1 font-semibold text-gray-300">Attachments</div>
            {(step.attachments ?? []).length === 0 ? (
              <div className="text-gray-500">No attachment links yet.</div>
            ) : (
              (step.attachments ?? []).map((attachment) => (
                <div key={attachment.id} className="mb-2 flex items-start gap-2">
                  {editingAttachmentId === attachment.id ? (
                    <span className="flex-1">
                      <input
                        value={attachmentLabel}
                        onChange={(event) => setAttachmentLabel(event.target.value)}
                        aria-label="Attachment label"
                        className="mr-2 border-b border-neon-blue bg-transparent text-gray-200 outline-none"
                      />
                      <input
                        value={attachmentLocation}
                        onChange={(event) => setAttachmentLocation(event.target.value)}
                        aria-label="Attachment location"
                        className="border-b border-neon-blue bg-transparent text-gray-200 outline-none"
                      />
                    </span>
                  ) : (
                    <a
                      href={attachment.location}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 break-words text-neon-blue underline"
                      title={attachment.location}
                    >
                      {attachment.label}
                      <span className="ml-1 text-[10px] text-gray-500">{attachment.location}</span>
                    </a>
                  )}
                  {isAdmin && (
                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (editingAttachmentId === attachment.id) void saveAttachment()
                          else {
                            setEditingAttachmentId(attachment.id)
                            setAttachmentLabel(attachment.label)
                            setAttachmentLocation(attachment.location)
                          }
                        }}
                        className="text-gray-500 hover:text-neon-blue"
                      >
                        {editingAttachmentId === attachment.id ? 'Save' : 'Edit'}
                      </button>
                      <button type="button" onClick={() => void removeAttachment(attachment.id)} className="text-gray-500 hover:text-neon-red">
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
            {isAdmin && editingAttachmentId === null && (
              <div className="mt-2 grid gap-2">
                <input
                  value={attachmentLabel}
                  onChange={(event) => setAttachmentLabel(event.target.value)}
                  placeholder="Attachment label"
                  aria-label="Attachment label"
                  className="border-b border-gray-700 bg-transparent px-1 py-1 text-gray-200 outline-none focus:border-neon-blue"
                />
                <input
                  value={attachmentLocation}
                  onChange={(event) => setAttachmentLocation(event.target.value)}
                  placeholder="Web link or local location"
                  aria-label="Attachment location"
                  className="border-b border-gray-700 bg-transparent px-1 py-1 text-gray-200 outline-none focus:border-neon-blue"
                />
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Local file locations may only open on the device where they exist.</span>
                  <label className="cursor-pointer text-neon-blue">
                    Choose file
                    <input
                      type="file"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (!file) return
                        setAttachmentLabel((current) => current || file.name)
                        setAttachmentLocation(`file:///${file.name}`)
                      }}
                    />
                  </label>
                </div>
                {attachmentError && <div className="text-neon-red" role="alert">{attachmentError}</div>}
                <button type="button" onClick={() => void saveAttachment()} className="justify-self-end text-neon-blue">
                  Add attachment
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Timer list */}
      <TimerList
        stepId={step.id}
        projectId={step.projectId}
        isAdmin={isAdmin}
        isExpanded={showTimers}
      />
    </div>
  )
})
