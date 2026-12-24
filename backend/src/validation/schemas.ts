import { z } from 'zod';

const dueDateSchema = z.string().refine((value) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(value);
  if (!match) return false;

  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  year += year >= 70 ? 1900 : 2000;

  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}, 'Due date must be a valid dd/mm/yy calendar date');

export const projectCreateSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
  priorityIndex: z.number().int().optional(), // Allow negative values for archived projects
  isPublic: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  dueDate: dueDateSchema.nullable().optional(),
  tabId: z.string().optional().nullable(), // Allow any string ID for legacy tabs
});

export const projectUpdateSchema = projectCreateSchema.partial();

export const stepCreateSchema = z.object({
  projectId: z.string().uuid(),
  content: z.string().min(1).max(500),
  stepOrder: z.number().int().min(0).optional(),
  status: z.enum(['CLEAR', 'HOLD_POINT', 'DECISION_POINT', 'COMPLETE']).optional(),
  dueDate: dueDateSchema.nullable().optional(),
  clientId: z.string().uuid().optional(),
});

export const stepUpdateSchema = stepCreateSchema.partial().omit({ projectId: true });

export const stepNoteCreateSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});

export const stepNoteUpdateSchema = stepNoteCreateSchema.partial();

export function isValidAttachmentLocation(location: string): boolean {
  const value = location.trim();
  if (!value) return false;
  if (/^(https?:\/\/|mailto:)/i.test(value)) {
    try {
      const url = new URL(value);
      return !!url.protocol && (!!url.hostname || url.protocol === 'mailto:')
    } catch {
      return false
    }
  }
  if (/^(\/|\.{1,2}[\\/]|#)/.test(value)) return true
  if (/^(?:[A-Za-z]:[\\/]|\\\\[^\\]+[\\/])/i.test(value)) return true
  if (/^file:/i.test(value)) return true
  return false
}

export const stepAttachmentCreateSchema = z.object({
  label: z.string().trim().min(1).max(200),
  location: z.string().trim().min(1).max(2048).refine(isValidAttachmentLocation, {
    message: 'Invalid attachment location',
  }),
});

export const stepAttachmentUpdateSchema = stepAttachmentCreateSchema.partial();

export const tabCreateSchema = z.object({
  name: z.string().min(1).max(100),
  visibility: z.enum(['public', 'private']).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export const tabUpdateSchema = tabCreateSchema.partial();

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const timerCreateSchema = z.object({
  stepId: z.string().uuid(),
  projectId: z.string().uuid(),
  description: z.string().max(200).optional(),
});

export const timerUpdateSchema = z.object({
  description: z.string().max(200).optional(),
  checkInDisabled: z.boolean().optional(),
  elapsedSeconds: z.number().int().min(0).optional(),
});
