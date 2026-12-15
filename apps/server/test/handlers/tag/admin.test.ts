import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()

/** Authenticated admin session */
const requestAdmin = supertest.agent(server)
/** Unauthenticated session */
const requestAnon = supertest.agent(server)

const adminUser = userSeeds.admin

// Shared state across serial tests
let createdTagId: string

// ─── Setup ──────────────────────────────────────────────────────────────────

beforeAll(async () => {
  const res = await requestAdmin
    .post('/api/account/login')
    .send({
      username: adminUser.uid,
      password: await encryptData(adminUser.pwd!),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

// ─── Access control ─────────────────────────────────────────────────────────

it('unauthenticated user cannot GET /api/admin/tags', async () => {
  const res = await requestAnon.get('/api/admin/tags')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('unauthenticated user cannot POST /api/admin/tags', async () => {
  const res = await requestAnon
    .post('/api/admin/tags')
    .send({ name: 'unauthorized', color: 'default' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('unauthenticated user cannot PUT /api/admin/tags/:tagId', async () => {
  const res = await requestAnon
    .put('/api/admin/tags/000000000000000000000000')
    .send({ name: 'unauthorized' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

// ─── findTags ───────────────────────────────────────────────────────────────

it('gET /api/admin/tags returns tag list', async () => {
  const res = await requestAdmin.get('/api/admin/tags')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data)).toBe(true)
})

it('gET /api/admin/tags items include admin fields', async () => {
  const res = await requestAdmin.get('/api/admin/tags')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  // If any tags exist, verify shape; otherwise just confirm the response
  for (const tag of res.body.data as any[]) {
    expect(typeof tag.id).toBe('string')
    expect(tag.id).toMatch(/^[0-9a-f]{24}$/i)
    expect(typeof tag.name).toBe('string')
    expect(typeof tag.color).toBe('string')
  }
})

// ─── createTag ──────────────────────────────────────────────────────────────

it('pOST /api/admin/tags fails with missing name', async () => {
  const res = await requestAdmin
    .post('/api/admin/tags')
    .send({ color: 'default' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('pOST /api/admin/tags fails with missing color', async () => {
  const res = await requestAdmin
    .post('/api/admin/tags')
    .send({ name: 'no-color-tag' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('pOST /api/admin/tags fails with invalid color', async () => {
  const res = await requestAdmin
    .post('/api/admin/tags')
    .send({ name: 'bad-color', color: 'notacolor' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('pOST /api/admin/tags fails when name is too long', async () => {
  const res = await requestAdmin
    .post('/api/admin/tags')
    .send({ name: 'a'.repeat(31), color: 'default' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('pOST /api/admin/tags creates a tag successfully', async () => {
  const res = await requestAdmin
    .post('/api/admin/tags')
    .send({ name: 'ava-test-tag', color: 'blue' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data).toBe(null)

  // Confirm the tag now appears in the list
  const list = await requestAdmin.get('/api/admin/tags')
  expect(list.body.success).toBe(true)
  const created = (list.body.data as any[]).find((tag: any) => tag.name === 'ava-test-tag')
  expect(created).toBeTruthy()
  expect(created.color).toBe('blue')
  createdTagId = created.id
})

// ─── updateTag ──────────────────────────────────────────────────────────────

it('pUT /api/admin/tags/:tagId fails with non-ObjectId tagId', async () => {
  const res = await requestAdmin
    .put('/api/admin/tags/not-an-object-id')
    .send({ name: 'updated' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('pUT /api/admin/tags/:tagId fails with negative tagId', async () => {
  const res = await requestAdmin
    .put('/api/admin/tags/-1')
    .send({ name: 'updated' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('pUT /api/admin/tags/:tagId fails with invalid color', async () => {
  const res = await requestAdmin
    .put('/api/admin/tags/000000000000000000000001')
    .send({ color: 'notacolor' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('pUT /api/admin/tags/:tagId returns 404 for non-existent tag', async () => {
  const res = await requestAdmin
    .put('/api/admin/tags/000000000000000000000000')
    .send({ name: 'ghost' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('pUT /api/admin/tags/:tagId updates name and color', async () => {
  expect(createdTagId, 'createTag serial test must run first').toBeTruthy()

  const res = await requestAdmin
    .put(`/api/admin/tags/${createdTagId}`)
    .send({ name: 'ava-test-tag-updated', color: 'red' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data).toBe(null)

  // Confirm mutation in list
  const list = await requestAdmin.get('/api/admin/tags')
  const updated = (list.body.data as any[]).find((tag: any) => tag.id === createdTagId)
  expect(updated).toBeTruthy()
  expect(updated.name).toBe('ava-test-tag-updated')
  expect(updated.color).toBe('red')
})

it('pUT /api/admin/tags/:tagId can update name only', async () => {
  expect(createdTagId, 'createTag serial test must run first').toBeTruthy()

  const res = await requestAdmin
    .put(`/api/admin/tags/${createdTagId}`)
    .send({ name: 'ava-test-name-only' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('pUT /api/admin/tags/:tagId can update color only', async () => {
  expect(createdTagId, 'createTag serial test must run first').toBeTruthy()

  const res = await requestAdmin
    .put(`/api/admin/tags/${createdTagId}`)
    .send({ color: 'green' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

afterAll(() => {
  server.close()
})
