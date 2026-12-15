import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

// ─── GET /api/tags ──────────────────────────────────────────────────────────

it('gET /api/tags is accessible without authentication', async () => {
  const res = await request.get('/api/tags')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data)).toBe(true)
})

it('gET /api/tags response has correct content-type', async () => {
  const res = await request.get('/api/tags')
  expect(res.status).toBe(200)
  expect(res.type).toMatch(/application\/json/)
})

it('gET /api/tags items have public-safe shape (no createdAt/updatedAt)', async () => {
  const res = await request.get('/api/tags')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  for (const tag of res.body.data as any[]) {
    expect(typeof tag.id).toBe('string')
    expect(tag.id).toMatch(/^[0-9a-f]{24}$/i)
    expect(typeof tag.name).toBe('string')
    expect(typeof tag.color).toBe('string')
    expect('createdAt' in tag).toBe(false)
    expect('updatedAt' in tag).toBe(false)
  }
})

afterAll(() => {
  server.close()
})
