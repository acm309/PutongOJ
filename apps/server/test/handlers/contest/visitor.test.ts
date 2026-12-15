import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

// ─── GET /api/contests ────────────────────────────────────────────────────────

it('list contests (unauthenticated)', async () => {
  const res = await request.get('/api/contests')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data).toBeTruthy()
  expect(Array.isArray(res.body.data.docs)).toBe(true)
  expect(typeof res.body.data.total).toBe('number')
  expect(typeof res.body.data.page).toBe('number')
  expect(typeof res.body.data.pages).toBe('number')
  expect(typeof res.body.data.limit).toBe('number')
})

it('list contests with title filter that matches nothing', async () => {
  const res = await request.get('/api/contests').query({ title: 'Nonexistent XYZ 999' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.total).toBe(0)
  expect(res.body.data.docs.length).toBe(0)
})

it('list contests with pagination', async () => {
  const res = await request.get('/api/contests').query({ page: 1, pageSize: 2 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.length <= 2).toBe(true)
})

it('list contests with invalid sortBy is rejected', async () => {
  const res = await request.get('/api/contests').query({ sortBy: 'invalid' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

// ─── Authenticated-only endpoints return 401 for unauthenticated visitors ─────

it('get contest detail without login returns 401', async () => {
  const res = await request.get('/api/contests/1')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('get participation status without login returns 401', async () => {
  const res = await request.get('/api/contests/1/participation')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('participate without login returns 401', async () => {
  const res = await request.post('/api/contests/1/participation').send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('get ranklist without login returns 401', async () => {
  const res = await request.get('/api/contests/1/ranklist')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

afterAll(() => {
  server.close()
})
