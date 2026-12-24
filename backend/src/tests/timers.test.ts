import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import express from 'express'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'
import timerRoutes from '../routes/timers.js'
import { initDb } from '../db/database.js'

const now = new Date().toISOString()
const authToken = jwt.sign(
  { id: 'admin', email: 'admin@example.com' },
  process.env.JWT_SECRET || 'dev-secret'
)

let app: express.Express
let testDb: Database.Database

function seedTimer(id: string, stepId: string, isRunning: boolean, startedAt: string | null, elapsedSeconds: number) {
  testDb.prepare(`
    INSERT INTO timers (id, step_id, project_id, description, elapsed_seconds, is_running, started_at, check_in_disabled, created_at, updated_at)
    VALUES (?, ?, 'project-1', ?, ?, ?, ?, 0, ?, ?)
  `).run(id, stepId, id, elapsedSeconds, isRunning ? 1 : 0, startedAt, now, now)
}

describe('Timer lifecycle', () => {
  beforeEach(() => {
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
  })

  afterAll(() => {
    if (testDb) testDb.close()
  })

  it('returns every Timer changed when starting another Timer', async () => {
    const response = await request(app)
      .post('/api/timers/timer-b/start')
      .set('Authorization', `Bearer ${authToken}`)

    expect(response.status).toBe(200)
    expect(response.body.timers).toHaveLength(2)
    expect(response.body.timers).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'timer-a', isRunning: false, startedAt: null }),
      expect.objectContaining({ id: 'timer-b', isRunning: true }),
    ]))
    expect(response.body.timers.find((timer: { id: string }) => timer.id === 'timer-a').elapsedSeconds)
      .toBeGreaterThanOrEqual(35)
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

  it('leaves only one Timer running when starts race', async () => {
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
    expect([
      ...firstStep.body.timers,
      ...secondStep.body.timers,
    ].filter((timer: { isRunning: boolean }) => timer.isRunning)).toHaveLength(1)
  })
})
