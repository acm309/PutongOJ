import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

// Use an existing seed problem for endpoint accessibility checks.
const testPid = 1000
const dummyUuid = '00000000-0000-0000-0000-000000000000'

it('list testcases requires login', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('create testcase requires login', async () => {
  const res = await request
    .post(`/api/problem/${testPid}/testcases`)
    .send({ in: '1 2\n', out: '3\n' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('export testcases requires login', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases/export`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('get testcase content requires login', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases/${dummyUuid}.in`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('remove testcase requires login', async () => {
  const res = await request.delete(`/api/problem/${testPid}/testcases/${dummyUuid}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

afterAll(() => {
  server.close()
})
