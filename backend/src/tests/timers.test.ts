import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import express from 'express'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'
import timerRoutes from '../routes/timers.js'
import projectRoutes from '../routes/projects.js'
import tabRoutes from '../routes/tabs.js'
import { initDb } from '../db/database.js'

const now = new Date().toISOString()
const authToken = jwt.sign(
  { id: 'admin', email: 'admin@example.com' },
  process.env.JWT_SECRET || 'dev-secret'
)

let app: express.Express
let testDb: Database.Database

function seedTimer(id: string, stepId: string, isRunning: boolean, startedAt: string | null, elapsedSeconds: number, projectId = 'project-1') {
  testDb.prepare(`
    INSERT INTO timers (id, step_id, project_id, description, elapsed_seconds, is_running, started_at, check_in_disabled, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(id, stepId, projectId, id, elapsedSeconds, isRunning ? 1 : 0, startedAt, now, now)
}

describe('Timer lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-01T00:00:10.000Z'))
    testDb = new Database(':memory:')
    testDb.pragma('foreign_keys = ON')
    initDb(testDb)

    testDb.prepare(`
      INSERT INTO projects (id, title, priority_index, is_public, is_archived, is_deleted, tab_id, created_at, updated_at)
      VALUES ('project-1', 'Project', 0, 1, 0, 0, '00000000-0000-0000-0000-000000000001', ?, ?)
    `).run(now, now)
    testDb.prepare(`
      INSERT INTO steps (id, project_id, content, step_order, status, created_at, updated_at)
      VALUES ('step-a', 'project-1', 'First step', 0, 'CLEAR', ?, ?),
             ('step-b', 'project-1', 'Second step', 1, 'CLEAR', ?, ?)
    `).run(now, now, now, now)

    seedTimer('timer-a', 'step-a', true, new Date(Date.now() - 5000).toISOString(), 30)
    seedTimer('timer-b', 'step-b', false, null, 12)

    app = express()
    app.use(express.json())
    app.use('/api/timers', timerRoutes)
    app.use('/api/projects', projectRoutes)
    app.use('/api/tabs', tabRoutes)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  afterAll(() => {
    if (testDb) testDb.close()
  })

  it('requires authentication for application-wide running Timer discovery', async () => {
    const response = await request(app).get('/api/timers/running')

    expect(response.status).toBe(401)
    expect(response.body.timers).toBeUndefined()
  })

  it('discovers all and only running Timers with context across hidden Projects in deterministic order', async () => {
    testDb.prepare(`
      INSERT INTO tabs (id, name, visibility, sort_order, created_at)
      VALUES ('tab-2', 'Second tab', 'private', 1, ?)
    `).run(now)
    testDb.prepare(`
      INSERT INTO projects (id, title, priority_index, is_public, is_archived, is_deleted, tab_id, created_at, updated_at)
      VALUES
        ('project-private', 'Private Project', 1, 0, 0, 0, 'tab-2', ?, ?),
        ('project-archived', 'Archived Project', 2, 1, 1, 0, '00000000-0000-0000-0000-000000000001', ?, ?),
        ('project-deleted', 'Deleted Project', 3, 1, 0, 1, '00000000-0000-0000-0000-000000000001', ?, ?)
    `).run(now, now, now, now, now, now)
    testDb.prepare(`
      INSERT INTO steps (id, project_id, content, step_order, status, created_at, updated_at)
      VALUES
        ('step-private', 'project-private', 'Unmounted private Step', 0, 'CLEAR', ?, ?),
        ('step-archived', 'project-archived', 'Archived Step', 0, 'CLEAR', ?, ?),
        ('step-deleted', 'project-deleted', 'Deleted Step', 0, 'CLEAR', ?, ?)
    `).run(now, now, now, now, now, now)

    seedTimer('timer-c', 'step-private', true, '2025-12-31T23:59:59.000Z', 4, 'project-private')
    seedTimer('timer-0', 'step-archived', true, '2026-01-01T00:00:05.000Z', 8, 'project-archived')
    seedTimer('timer-z', 'step-deleted', true, '2026-01-01T00:00:08.000Z', 16, 'project-deleted')
    seedTimer('timer-paused', 'step-private', false, null, 32, 'project-private')

    const response = await request(app)
      .get('/api/timers/running')
      .set('Authorization', `Bearer ${authToken}`)

    expect(response.status).toBe(200)
    expect(response.body.timers.map((timer: { id: string }) => timer.id)).toEqual([
      'timer-c',
      'timer-0',
      'timer-a',
      'timer-z',
    ])
    expect(response.body.timers.every((timer: { isRunning: boolean }) => timer.isRunning)).toBe(true)
    expect(response.body.timers).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: 'timer-c',
        projectId: 'project-private',
        stepId: 'step-private',
        projectTitle: 'Private Project',
        stepContent: 'Unmounted private Step',
      }),
      expect.objectContaining({
        id: 'timer-0',
        projectTitle: 'Archived Project',
        stepContent: 'Archived Step',
      }),
      expect.objectContaining({
        id: 'timer-z',
        projectTitle: 'Deleted Project',
        stepContent: 'Deleted Step',
      }),
    ]))
  })

  it('starts only the requested Timer without changing an existing running Timer', async () => {
    const before = await request(app)
      .get('/api/timers?stepId=step-a')
      .set('Authorization', `Bearer ${authToken}`)

    const response = await request(app)
      .post('/api/timers/timer-b/start')
      .set('Authorization', `Bearer ${authToken}`)

    expect(response.status).toBe(200)
    expect(response.body.timers).toHaveLength(1)
    expect(response.body.timers[0]).toMatchObject({ id: 'timer-b', isRunning: true })

    const after = await request(app)
      .get('/api/timers?stepId=step-a')
      .set('Authorization', `Bearer ${authToken}`)
    expect(after.body.timers[0]).toMatchObject({
      id: 'timer-a',
      isRunning: true,
      elapsedSeconds: before.body.timers[0].elapsedSeconds,
      startedAt: before.body.timers[0].startedAt,
    })
  })

  it('returns an already-running Timer unchanged without restarting its active segment', async () => {
    const before = await request(app)
      .get('/api/timers?stepId=step-a')
      .set('Authorization', `Bearer ${authToken}`)

    const response = await request(app)
      .post('/api/timers/timer-a/start')
      .set('Authorization', `Bearer ${authToken}`)

    expect(response.status).toBe(200)
    expect(response.body.timers).toEqual([before.body.timers[0]])

    const after = await request(app)
      .get('/api/timers?stepId=step-a')
      .set('Authorization', `Bearer ${authToken}`)
    expect(after.body.timers).toEqual(before.body.timers)
  })

  it('keeps the previous Timer running if starting the requested Timer fails', async () => {
    testDb.exec(`
      CREATE TRIGGER reject_timer_b_start
      BEFORE UPDATE OF is_running ON timers
      WHEN NEW.id = 'timer-b' AND NEW.is_running = 1
      BEGIN
        SELECT RAISE(ABORT, 'start rejected');
      END;
    `)

    const response = await request(app)
      .post('/api/timers/timer-b/start')
      .set('Authorization', `Bearer ${authToken}`)

    expect(response.status).toBe(500)

    const firstStep = await request(app)
      .get('/api/timers?stepId=step-a')
      .set('Authorization', `Bearer ${authToken}`)
    const secondStep = await request(app)
      .get('/api/timers?stepId=step-b')
      .set('Authorization', `Bearer ${authToken}`)

    expect(firstStep.body.timers[0]).toMatchObject({ id: 'timer-a', isRunning: true })
    expect(secondStep.body.timers[0]).toMatchObject({ id: 'timer-b', isRunning: false })
  })

  it('persists both running states when starts race', async () => {
    const responses = await Promise.all([
      request(app)
        .post('/api/timers/timer-a/start')
        .set('Authorization', `Bearer ${authToken}`),
      request(app)
        .post('/api/timers/timer-b/start')
        .set('Authorization', `Bearer ${authToken}`),
    ])
    const [firstStep, secondStep] = await Promise.all([
      request(app)
        .get('/api/timers?stepId=step-a')
        .set('Authorization', `Bearer ${authToken}`),
      request(app)
        .get('/api/timers?stepId=step-b')
        .set('Authorization', `Bearer ${authToken}`),
    ])

    expect(responses.map((response) => response.status)).toEqual([200, 200])
    expect(firstStep.body.timers[0]).toMatchObject({ id: 'timer-a', isRunning: true })
    expect(secondStep.body.timers[0]).toMatchObject({ id: 'timer-b', isRunning: true })
  })

  it('keeps another running Timer untouched across stop, resume, reset, and delete', async () => {
    const before = await request(app)
      .get('/api/timers?stepId=step-a')
      .set('Authorization', `Bearer ${authToken}`)
    const runningA = before.body.timers[0]
    const start = await request(app)
      .post('/api/timers/timer-b/start')
      .set('Authorization', `Bearer ${authToken}`)
    expect(start.status).toBe(200)

    const stop = await request(app)
      .post('/api/timers/timer-b/stop')
      .set('Authorization', `Bearer ${authToken}`)
    expect(stop.status).toBe(200)
    expect(stop.body.timer).toMatchObject({ id: 'timer-b', isRunning: false, startedAt: null })
    expect(stop.body.timer.elapsedSeconds).toBeGreaterThanOrEqual(12)

    const resume = await request(app)
      .post('/api/timers/timer-b/start')
      .set('Authorization', `Bearer ${authToken}`)
    expect(resume.status).toBe(200)
    expect(resume.body.timers).toHaveLength(1)
    expect(resume.body.timers[0]).toMatchObject({ id: 'timer-b', isRunning: true })

    const reset = await request(app)
      .post('/api/timers/timer-b/reset')
      .set('Authorization', `Bearer ${authToken}`)
    expect(reset.status).toBe(200)
    expect(reset.body.timer).toMatchObject({ id: 'timer-b', elapsedSeconds: 0, isRunning: false })

    const remove = await request(app)
      .delete('/api/timers/timer-b')
      .set('Authorization', `Bearer ${authToken}`)
    expect(remove.status).toBe(204)

    const firstStep = await request(app)
      .get('/api/timers?stepId=step-a')
      .set('Authorization', `Bearer ${authToken}`)
    expect(firstStep.body.timers[0]).toMatchObject({
      id: 'timer-a',
      isRunning: true,
      elapsedSeconds: 30,
      startedAt: runningA.startedAt,
    })
  })

  it('adds every running Timer banked and active duration to Project and Tab totals', async () => {
    const start = await request(app)
      .post('/api/timers/timer-b/start')
      .set('Authorization', `Bearer ${authToken}`)
    expect(start.status).toBe(200)

    vi.setSystemTime(new Date('2026-01-01T00:00:15.000Z'))
    const [projectTotal, tabTotal] = await Promise.all([
      request(app)
        .get('/api/projects/project-1/total-time')
        .set('Authorization', `Bearer ${authToken}`),
      request(app)
        .get('/api/tabs/00000000-0000-0000-0000-000000000001/total-time')
        .set('Authorization', `Bearer ${authToken}`),
    ])

    // Timer A: 30 banked + 10 active. Timer B: 12 banked + 5 active.
    expect(projectTotal.status).toBe(200)
    expect(tabTotal.status).toBe(200)
    expect(projectTotal.body.totalSeconds).toBe(57)
    expect(tabTotal.body.totalSeconds).toBe(57)
  })
})
