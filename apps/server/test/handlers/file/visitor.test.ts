import { resolve } from 'node:path'
import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

const filepath = resolve(import.meta.dirname, '../utils.test.ts')

it('visitor cannot upload a file', async () => {
  const res = await request
    .post('/api/upload')
    .attach('image', filepath)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('visitor cannot list files', async () => {
  const res = await request
    .get('/api/files')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('visitor cannot delete a file', async () => {
  const res = await request
    .delete('/api/files/nonexistent-key')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

afterAll(() => {
  server.close()
})
