import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import express from 'express'
import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import authRoutes from '../routes/auth.js'
import projectRoutes from '../routes/projects.js'
import stepRoutes from '../routes/steps.js'
import { initDb } from '../db/database.js'

let app: express.Express
let testDb: Database.Database
let authToken: string
let projectId: string
let stepId: string

describe('Step notes and attachments', () => {
  beforeAll(() => {
    process.env.ADMIN_EMAIL = 'admin@example.com'
    process.env.ADMIN_PASSWORD_HASH = bcrypt.hashSync('admin123', 10)
    app = express()
    app.use(express.json())
    app.use('/api/auth', authRoutes)
    app.use('/api/projects', projectRoutes)
    app.use('/api/steps', stepRoutes)
  })

  beforeEach(async () => {
    testDb = new Database(':memory:')
    testDb.pragma('foreign_keys = ON')
    initDb(testDb)

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@example.com', password: 'admin123' })
    authToken = login.body.accessToken

    const project = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ title: 'Test Project', isPublic: true })
    expect(project.status).toBe(201)
    projectId = project.body.project.id

    const step = await request(app)
      .post(`/api/projects/${projectId}/steps`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Test Step' })
    stepId = step.body.step.id
  })

  afterAll(() => testDb?.close())

  it('creates, reads, updates, and deletes a persistent Step note', async () => {
    const created = await request(app)
      .post(`/api/steps/${stepId}/notes`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Keep this context' })
    expect(created.status).toBe(201)
    expect(created.body.note.content).toBe('Keep this context')

    const projectRead = await request(app).get('/api/projects')
    const step = projectRead.body.projects.find((p: any) => p.id === projectId).steps.find((s: any) => s.id === stepId)
    expect(step.notes).toEqual([expect.objectContaining({ content: 'Keep this context' })])

    const updated = await request(app)
      .put(`/api/steps/${stepId}/notes/${created.body.note.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ content: 'Updated context' })
    expect(updated.status).toBe(200)
    expect(updated.body.note.content).toBe('Updated context')

    const deleted = await request(app)
      .delete(`/api/steps/${stepId}/notes/${created.body.note.id}`)
      .set('Authorization', `Bearer ${authToken}`)
    expect(deleted.status).toBe(204)

    const read = await request(app).get(`/api/steps/${stepId}/notes`)
    expect(read.body.notes).toEqual([])
  })

  it('stores attachment metadata and rejects unusable locations', async () => {
    const created = await request(app)
      .post(`/api/steps/${stepId}/attachments`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ label: 'Design brief', location: 'https://example.com/brief' })
    expect(created.status).toBe(201)
    expect(created.body.attachment).toMatchObject({
      stepId,
      label: 'Design brief',
      location: 'https://example.com/brief',
    })

    const invalid = await request(app)
      .post(`/api/steps/${stepId}/attachments`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ label: 'Bad', location: 'javascript:alert(1)' })
    expect(invalid.status).toBe(400)
    expect(invalid.body.error).toContain('attachment')

    const updated = await request(app)
      .put(`/api/steps/${stepId}/attachments/${created.body.attachment.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ label: 'Moved brief', location: 'C:\\Shared\\brief.pdf' })
    expect(updated.status).toBe(200)
    expect(updated.body.attachment.location).toBe('C:\\Shared\\brief.pdf')

    const deleted = await request(app)
      .delete(`/api/steps/${stepId}/attachments/${created.body.attachment.id}`)
      .set('Authorization', `Bearer ${authToken}`)
    expect(deleted.status).toBe(204)
  })

  it('does not allow edits without administrator authentication', async () => {
    const res = await request(app)
      .post(`/api/steps/${stepId}/notes`)
      .send({ content: 'No access' })
    expect(res.status).toBe(401)
  })
})
