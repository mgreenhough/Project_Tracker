import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import express from 'express'
import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import authRoutes from '../routes/auth.js'
import projectRoutes from '../routes/projects.js'
import { initDb } from '../db/database.js'

let app: express.Express
let testDb: Database.Database
let authToken: string

function setupTestDb() {
  testDb = new Database(':memory:')
  testDb.pragma('journal_mode = WAL')
  testDb.pragma('foreign_keys = ON')
  initDb(testDb)
}

async function getAuthToken(): Promise<string> {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@example.com', password: 'admin123' })
  return res.body.accessToken
}

describe('Project due dates', () => {
  beforeAll(() => {
    process.env.ADMIN_PASSWORD_HASH = bcrypt.hashSync('admin123', 4)
    process.env.ADMIN_EMAIL = 'admin@example.com'
    app = express()
    app.use(express.json())
    app.use('/api/auth', authRoutes)
    app.use('/api/projects', projectRoutes)
  })

  beforeEach(async () => {
    setupTestDb()
    authToken = await getAuthToken()
  })

  afterAll(() => {
    if (testDb) testDb.close()
  })

  it('creates, changes, clears, and reloads a Project due date', async () => {
    const create = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: 'Calendar project', dueDate: '31/12/26' })

    expect(create.status).toBe(201)
    expect(create.body.project.dueDate).toBe('31/12/26')

    const update = await request(app)
      .put(`/api/projects/${create.body.project.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ dueDate: '01/01/27' })

    expect(update.status).toBe(200)
    expect(update.body.project.dueDate).toBe('01/01/27')

    const clear = await request(app)
      .put(`/api/projects/${create.body.project.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ dueDate: null })

    expect(clear.status).toBe(200)
    expect(clear.body.project.dueDate).toBeNull()

    const setAgain = await request(app)
      .put(`/api/projects/${create.body.project.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ dueDate: '15/02/27' })

    const reload = await request(app).get('/api/projects')
    expect(setAgain.status).toBe(200)
    expect(reload.status).toBe(200)
    expect(reload.body.projects.find((project: any) => project.id === create.body.project.id)?.dueDate)
      .toBe('15/02/27')
  })

  it.each([
    ['malformed text', 'tomorrow'],
    ['missing digits', '1/2/27'],
    ['impossible calendar date', '31/02/27'],
  ])('rejects %s', async (_label, dueDate) => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: 'Invalid date project', dueDate })

    expect(res.status).toBe(400)
  })

  it('soft-deletes a Project and excludes it from reload', async () => {
    const create = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: 'Delete project' })

    expect(create.status).toBe(201)

    const remove = await request(app)
      .delete(`/api/projects/${create.body.project.id}`)
      .set('Authorization', `Bearer ${authToken}`)

    expect(remove.status).toBe(204)

    const reload = await request(app).get('/api/projects')
    expect(reload.status).toBe(200)
    expect(reload.body.projects.find((project: any) => project.id === create.body.project.id)).toBeUndefined()

    const missing = await request(app)
      .delete(`/api/projects/${create.body.project.id}`)
      .set('Authorization', `Bearer ${authToken}`)
    expect(missing.status).toBe(204)
  })
})
