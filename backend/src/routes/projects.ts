import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/database.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { projectCreateSchema, projectUpdateSchema, stepCreateSchema, stepUpdateSchema } from '../validation/schemas.js';

const router = Router();

interface ProjectOut {
  id: string;
  title: string;
  description: string | null;
  priorityIndex: number;
  isPublic: boolean;
  isArchived: boolean;
  isDeleted: boolean;
  dueDate: string | null;
  tabId: string | null;
  createdAt: string;
  updatedAt: string;
  steps: any[];
}

function rowToProject(row: any): ProjectOut {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    priorityIndex: row.priority_index,
    isPublic: !!row.is_public,
    isArchived: !!row.is_archived,
    isDeleted: !!row.is_deleted,
    dueDate: row.due_date,
    tabId: row.tab_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    steps: [],
  };
}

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

// Public GET /projects — returns all non-deleted public projects with steps
router.get('/', (req, res) => {
  const tabId = req.query.tabId as string | undefined;

  let sql = `SELECT * FROM projects WHERE is_deleted = 0 AND is_public = 1`;
  const params: any[] = [];

  if (tabId) {
    sql += ` AND tab_id = ?`;
    params.push(tabId);
  }

  sql += ` ORDER BY priority_index ASC`;

  const projectRows = db.prepare(sql).all(...params);

  const stepRows = projectRows.length > 0
    ? db.prepare(
        `SELECT * FROM steps WHERE project_id IN (${projectRows.map(() => '?').join(',')}) ORDER BY step_order ASC`
      ).all(projectRows.map((r: any) => r.id))
    : [];

  const projects = projectRows.map(rowToProject);
  const stepsByProject = new Map<string, any[]>();
  for (const s of stepRows as any[]) {
    const arr = stepsByProject.get(s.project_id) || [];
    arr.push(rowToStep(s));
    stepsByProject.set(s.project_id, arr);
  }

  // Fetch timer counts per step for all projects at once
  const stepIds = (stepRows as any[]).map((s) => s.id);
  const timerCounts = new Map<string, number>();
  if (stepIds.length > 0) {
    const placeholders = stepIds.map(() => '?').join(',');
    const countRows = db.prepare(
      `SELECT step_id, COUNT(*) as count FROM timers WHERE step_id IN (${placeholders}) GROUP BY step_id`
    ).all(...stepIds) as any[];
    for (const row of countRows) {
      timerCounts.set(row.step_id, row.count);
    }
  }

  const notesByStep = new Map<string, any[]>();
  const attachmentsByStep = new Map<string, any[]>();
  if (stepIds.length > 0) {
    const placeholders = stepIds.map(() => '?').join(',');
    const noteRows = db.prepare(
      `SELECT * FROM step_notes WHERE step_id IN (${placeholders}) ORDER BY created_at ASC`
    ).all(...stepIds) as any[];
    for (const row of noteRows) {
      const arr = notesByStep.get(row.step_id) || [];
      arr.push({
        id: row.id,
        stepId: row.step_id,
        content: row.content,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
      notesByStep.set(row.step_id, arr);
    }
    const attachmentRows = db.prepare(
      `SELECT * FROM step_attachments WHERE step_id IN (${placeholders}) ORDER BY created_at ASC`
    ).all(...stepIds) as any[];
    for (const row of attachmentRows) {
      const arr = attachmentsByStep.get(row.step_id) || [];
      arr.push({
        id: row.id,
        stepId: row.step_id,
        label: row.label,
        location: row.location,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
      attachmentsByStep.set(row.step_id, arr);
    }
  }

  for (const p of projects) {
    const steps = stepsByProject.get(p.id) || [];
    for (const s of steps) {
      s.timerCount = timerCounts.get(s.id) || 0;
      s.notes = notesByStep.get(s.id) || [];
      s.attachments = attachmentsByStep.get(s.id) || [];
    }
    p.steps = steps;
  }

  res.json({ projects });
});

// Admin POST /project
router.post('/', requireAuth, (req: AuthRequest, res) => {
  const parse = projectCreateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Validation failed', details: parse.error.flatten() });
    return;
  }

  const data = parse.data;
  const id = uuidv4();
  const now = new Date().toISOString();

  const maxPriority = db.prepare(`SELECT COALESCE(MAX(priority_index), -1) as max FROM projects`).get() as { max: number };
  const priorityIndex = data.priorityIndex ?? (maxPriority.max + 1);

  db.prepare(`
    INSERT INTO projects (id, title, description, priority_index, is_public, is_archived, is_deleted, due_date, tab_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    data.title,
    data.description ?? null,
    priorityIndex,
    data.isPublic ?? true ? 1 : 0,
    data.isArchived ?? false ? 1 : 0,
    0,
    data.dueDate ?? null,
    data.tabId ?? null,
    now,
    now
  );

  const row = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
  res.status(201).json({ project: rowToProject(row) });
});

// Admin PUT /project/:id
router.put('/:id', requireAuth, (req: AuthRequest, res) => {
  const parse = projectUpdateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Validation failed', details: parse.error.flatten() });
    return;
  }

  const { id } = req.params;
  const data = parse.data;
  const now = new Date().toISOString();

  const existing = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
  if (!existing) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  db.prepare(`
    UPDATE projects SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      priority_index = CASE WHEN ? IS NOT NULL THEN ? ELSE priority_index END,
      is_public = COALESCE(?, is_public),
      is_archived = COALESCE(?, is_archived),
      due_date = ?,
      tab_id = COALESCE(?, tab_id),
      updated_at = ?
    WHERE id = ?
  `).run(
    data.title ?? null,
    data.description ?? null,
    data.priorityIndex !== undefined ? data.priorityIndex : null,
    data.priorityIndex !== undefined ? data.priorityIndex : null,
    data.isPublic !== undefined ? (data.isPublic ? 1 : 0) : null,
    data.isArchived !== undefined ? (data.isArchived ? 1 : 0) : null,
    data.dueDate !== undefined ? data.dueDate : (existing as any).due_date,
    data.tabId !== undefined ? data.tabId : null,
    now,
    id
  );

  const row = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
  res.json({ project: rowToProject(row) });
});

// Admin DELETE /project/:id (soft delete)
router.delete('/:id', requireAuth, (req: AuthRequest, res) => {
  const { id } = req.params;
  const now = new Date().toISOString();

  const existing = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
  if (!existing) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  db.prepare(`UPDATE projects SET is_deleted = 1, updated_at = ? WHERE id = ?`).run(now, id);
  res.status(204).send();
});

// Admin POST /projects/:projectId/steps
router.post('/:projectId/steps', requireAuth, (req: AuthRequest, res) => {
  // Merge projectId from URL params into body for validation
  const parse = stepCreateSchema.safeParse({ ...req.body, projectId: req.params.projectId });
  if (!parse.success) {
    res.status(400).json({ error: 'Validation failed', details: parse.error.flatten() });
    return;
  }

  const data = parse.data;
  const { projectId } = req.params;
  const id = uuidv4();
  const now = new Date().toISOString();

  const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(projectId);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  const maxOrder = db.prepare(`SELECT COALESCE(MAX(step_order), -1) as max FROM steps WHERE project_id = ?`).get(projectId) as { max: number };
  const stepOrder = data.stepOrder ?? (maxOrder.max + 1);

  db.prepare(`
    INSERT INTO steps (id, project_id, content, step_order, status, due_date, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    projectId,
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

// Admin PUT /projects/:projectId/steps/:stepId
router.put('/:projectId/steps/:stepId', requireAuth, (req: AuthRequest, res) => {
  const parse = stepUpdateSchema.safeParse(req.body);
  if (!parse.success) {
    res.status(400).json({ error: 'Validation failed', details: parse.error.flatten() });
    return;
  }

  const { projectId, stepId } = req.params;
  const data = parse.data;
  const now = new Date().toISOString();

  const existing = db.prepare(`SELECT * FROM steps WHERE id = ? AND project_id = ?`).get(stepId, projectId);
  if (!existing) {
    // Silently skip - race condition during step creation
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
    WHERE id = ? AND project_id = ?
  `).run(
    data.content ?? null,
    data.stepOrder ?? null,
    data.status ?? null,
    data.dueDate !== undefined ? data.dueDate : (existing as any).due_date,
    now,
    stepId,
    projectId
  );

  const row = db.prepare(`SELECT * FROM steps WHERE id = ?`).get(stepId);
  res.json({ step: rowToStep(row) });
});

// Admin DELETE /projects/:projectId/steps/:stepId
router.delete('/:projectId/steps/:stepId', requireAuth, (req: AuthRequest, res) => {
  const { projectId, stepId } = req.params;

  const existing = db.prepare(`SELECT * FROM steps WHERE id = ? AND project_id = ?`).get(stepId, projectId);
  if (!existing) {
    // Silently skip - already deleted or race condition
    res.status(204).send();
    return;
  }

  db.prepare(`DELETE FROM steps WHERE id = ? AND project_id = ?`).run(stepId, projectId);
  res.status(204).send();
});

// GET /projects/:id/total-time — returns total elapsed time for all timers in a project
router.get('/:id/total-time', requireAuth, (req: AuthRequest, res) => {
  const { id } = req.params;

  const project = db.prepare(`SELECT * FROM projects WHERE id = ?`).get(id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  // Get all timers for this project
  const timers = db.prepare(`SELECT * FROM timers WHERE project_id = ?`).all(id) as any[];

  let totalSeconds = 0;

  for (const timer of timers) {
    totalSeconds += timer.elapsed_seconds;
    if (timer.is_running === 1 && timer.started_at) {
      const startedAt = new Date(timer.started_at).getTime();
      const nowTime = new Date().getTime();
      totalSeconds += Math.floor((nowTime - startedAt) / 1000);
    }
  }

  res.json({ totalSeconds });
});

export default router;
