import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)

const user = userSeeds.ugordon

beforeAll(async () => {
  const login = await request
    .post('/api/account/login')
    .send({
      username: user.uid,
      password: await encryptData(user.pwd!),
    })

  expect(login.status).toBe(200)
})

// 1004: reserved
it('normal user can not visit reserved problem', async () => {
  const res = await request
    .get('/api/problem/1004')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('query problem list', async () => {
  const res = await request
    .get('/api/problem')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data.list.docs)).toBe(true)
  expect(res.body.data.list.docs.length).toBe(res.body.data.list.total)
  expect(Array.isArray(res.body.data.solved)).toBeTruthy()
})

it('statistics for pid 1001', async () => {
  const res = await request
    .get('/api/problem/1001/statistics')

  expect(res.status).toBe(200)
  expect(res.body && res.body.success === true).toBeTruthy()
  expect(Array.isArray(res.body.data.judgeCounts)).toBeTruthy()
  expect(Array.isArray(res.body.data.timeDistribution)).toBeTruthy()
  expect(Array.isArray(res.body.data.memoryDistribution)).toBeTruthy()
})

afterAll(() => {
  server.close()
})
