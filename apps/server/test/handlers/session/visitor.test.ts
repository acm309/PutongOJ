import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)

it('bannded user login', async () => {
  const res = await request
    .post('/api/account/login')
    .send({
      username: userSeeds.banned.uid,
      password: await encryptData(userSeeds.banned.pwd!),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('non-exist user login', async () => {
  const res = await request
    .post('/api/account/login')
    .send({
      username: 'non-exist',
      password: await encryptData('non-exist'),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('wrong password login', async () => {
  const res = await request
    .post('/api/account/login')
    .send({
      username: userSeeds.admin.uid,
      password: await encryptData('wrong-password'),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('get session profile without login', async () => {
  const res = await request
    .get('/api/account/profile')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

afterAll(() => {
  server.close()
})
