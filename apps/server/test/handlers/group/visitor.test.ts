import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

it('group list', async () => {
  const res = await request
    .get('/api/group')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data)).toBeTruthy()

  const item = res.body.data[0]
  expect(typeof item.id).toBe('string')
  expect(item.id).toMatch(/^[0-9a-f]{24}$/i)
  expect(typeof item.title).toBe('string')
})

afterAll(() => {
  server.close()
})
