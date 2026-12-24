import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import {
  stepCreateSchema,
  stepUpdateSchema,
  stepNoteCreateSchema,
  stepNoteUpdateSchema,
  stepAttachmentCreateSchema,
  stepAttachmentUpdateSchema,
} from '../validation/schemas.js';
import { appendLog } from '../logger.js';

const router = Router();

function rowToStep(row: any) {
  return {
    id: row.id,
    projectId: row.project_id,
    content: row.content,
    stepOrder: row.step_order,
    status: row.status,
    dueDate: row.due_date,
    notes: [],
    attachments: [],
    timerCount: 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToNote(row: any) {
  return {
    id: row.id,
    stepId: row.step_id,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToAttachment(row: any) {
  return {
    id: row.id,
    stepId: row.step_id,
    label: row.label,
    location: row.location,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Admin POST /step
router.post('/', requireAuth, (req: AuthRequest, res) => {
  const parse = stepCreateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Validation failed', details: parse.error.flatten() });
    return;
  }

  const data = parse.data;
  const id = uuidv4();
  const now = new Date().toISOString();

  const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(data.projectId);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const maxOrder = db.prepare(`SELECT COALESCE(MAX(step_order), -1) as max FROM steps WHERE project_id = ?`).get(data.projectId) as { max: number };
  const stepOrder = data.stepOrder ?? (maxOrder.max + 1);

  db.prepare(`
    INSERT INTO steps (id, project_id, content, step_order, status, due_date, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    data.projectId,
    data.content,
    stepOrder,
    data.status ?? 'CLEAR',
    data.dueDate ?? null,
    now,
    now
  );

  const row = db.prepare(`SELECT * FROM steps WHERE id = ?`).get(id);
  res.status(201).json({ step: rowToStep(row), clientId: data.clientId ?? null });
});

// Admin PUT /step/:id
router.put('/:id', requireAuth, (req: AuthRequest, res) => {
  const parse = stepUpdateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Validation failed', details: parse.error.flatten() });
    return;
  }

  const { id } = req.params;
  const data = parse.data;
  const now = new Date().toISOString();

  const existing = db.prepare(`SELECT * FROM steps WHERE id = ?`).get(id);
  if (!existing) {
    appendLog('warn', 'Step not found for update', { params: req.params, body: req.body });
    res.status(404).json({ error: 'Step not found' });
    return;
  }

  db.prepare(`
    UPDATE steps SET
      content = COALESCE(?, content),
      step_order = COALESCE(?, step_order),
      status = COALESCE(?, status),
      due_date = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    data.content ?? null,
    data.stepOrder ?? null,
    data.status ?? null,
    data.dueDate !== undefined ? data.dueDate : undefined,
    now,
    id
  );

  const row = db.prepare(`SELECT * FROM steps WHERE id = ?`).get(id);
  res.json({ step: rowToStep(row) });
});

// Admin DELETE /step/:id
router.delete('/:id', requireAuth, (req: AuthRequest, res) => {
  const { id } = req.params;

  const existing = db.prepare(`SELECT * FROM steps WHERE id = ?`).get(id);
  if (!existing) {
    appendLog('warn', 'Step not found for delete', { params: req.params });
    res.status(404).json({ error: 'Step not found' });
    return;
  }

  db.prepare(`DELETE FROM steps WHERE id = ?`).run(id);
  res.status(204).send();
});

router.get('/:stepId/notes', (req, res) => {
  const step = db.prepare(`SELECT id FROM steps WHERE id = ?`).get(req.params.stepId);
  if (!step) {
    res.status(404).json({ error: 'Step not found' });
    return;
  }
  const rows = db.prepare(`SELECT * FROM step_notes WHERE step_id = ? ORDER BY created_at ASC`).all(req.params.stepId) as any[];
  res.json({ notes: rows.map(rowToNote) });
});

router.post('/:stepId/notes', requireAuth, (req: AuthRequest, res) => {
  const parse = stepNoteCreateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Validation failed', details: parse.error.flatten() });
    return;
  }
  const step = db.prepare(`SELECT id FROM steps WHERE id = ?`).get(req.params.stepId);
  if (!step) {
    res.status(404).json({ error: 'Step not found' });
    return;
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO step_notes (id, step_id, content, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, req.params.stepId, parse.data.content, now, now);
  const row = db.prepare(`SELECT * FROM step_notes WHERE id = ?`).get(id);
  res.status(201).json({ note: rowToNote(row) });
});

router.put('/:stepId/notes/:noteId', requireAuth, (req: AuthRequest, res) => {
  const parse = stepNoteUpdateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Validation failed', details: parse.error.flatten() });
    return;
  }
  const existing = db.prepare(`SELECT * FROM step_notes WHERE id = ? AND step_id = ?`).get(req.params.noteId, req.params.stepId);
  if (!existing) {
    res.status(404).json({ error: 'Step note not found' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE step_notes SET content = COALESCE(?, content), updated_at = ? WHERE id = ? AND step_id = ?
  `).run(parse.data.content ?? null, now, req.params.noteId, req.params.stepId);
  const row = db.prepare(`SELECT * FROM step_notes WHERE id = ?`).get(req.params.noteId);
  res.json({ note: rowToNote(row) });
});

router.delete('/:stepId/notes/:noteId', requireAuth, (req: AuthRequest, res) => {
  const existing = db.prepare(`SELECT id FROM step_notes WHERE id = ? AND step_id = ?`).get(req.params.noteId, req.params.stepId);
  if (!existing) {
    res.status(404).json({ error: 'Step note not found' });
    return;
  }
  db.prepare(`DELETE FROM step_notes WHERE id = ? AND step_id = ?`).run(req.params.noteId, req.params.stepId);
  res.status(204).send();
});

router.get('/:stepId/attachments', (req, res) => {
  const step = db.prepare(`SELECT id FROM steps WHERE id = ?`).get(req.params.stepId);
  if (!step) {
    res.status(404).json({ error: 'Step not found' });
    return;
  }
  const rows = db.prepare(`SELECT * FROM step_attachments WHERE step_id = ? ORDER BY created_at ASC`).all(req.params.stepId) as any[];
  res.json({ attachments: rows.map(rowToAttachment) });
});

router.post('/:stepId/attachments', requireAuth, (req: AuthRequest, res) => {
  const parse = stepAttachmentCreateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Invalid attachment value', details: parse.error.flatten() });
    return;
  }
  const step = db.prepare(`SELECT id FROM steps WHERE id = ?`).get(req.params.stepId);
  if (!step) {
    res.status(404).json({ error: 'Step not found' });
    return;
  }
  const id = uuidv4();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO step_attachments (id, step_id, label, location, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, req.params.stepId, parse.data.label, parse.data.location, now, now);
  const row = db.prepare(`SELECT * FROM step_attachments WHERE id = ?`).get(id);
  res.status(201).json({ attachment: rowToAttachment(row) });
});

router.put('/:stepId/attachments/:attachmentId', requireAuth, (req: AuthRequest, res) => {
  const parse = stepAttachmentUpdateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Invalid attachment value', details: parse.error.flatten() });
    return;
  }
  const existing = db.prepare(`SELECT * FROM step_attachments WHERE id = ? AND step_id = ?`).get(req.params.attachmentId, req.params.stepId);
  if (!existing) {
    res.status(404).json({ error: 'Step attachment not found' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE step_attachments
    SET label = COALESCE(?, label), location = COALESCE(?, location), updated_at = ?
    WHERE id = ? AND step_id = ?
  `).run(parse.data.label ?? null, parse.data.location ?? null, now, req.params.attachmentId, req.params.stepId);
  const row = db.prepare(`SELECT * FROM step_attachments WHERE id = ?`).get(req.params.attachmentId);
  res.json({ attachment: rowToAttachment(row) });
});

router.delete('/:stepId/attachments/:attachmentId', requireAuth, (req: AuthRequest, res) => {
  const existing = db.prepare(`SELECT id FROM step_attachments WHERE id = ? AND step_id = ?`).get(req.params.attachmentId, req.params.stepId);
  if (!existing) {
    res.status(404).json({ error: 'Step attachment not found' });
    return;
  }
  db.prepare(`DELETE FROM step_attachments WHERE id = ? AND step_id = ?`).run(req.params.attachmentId, req.params.stepId);
  res.status(204).send();
});

export default router;
