import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()

const requestRoot = supertest.agent(server)
const requestUser = supertest.agent(server)
const requestAnon = supertest.agent(server)

beforeAll(async () => {
  const rootLogin = await requestRoot
    .post('/api/account/login')
    .send({
      username: userSeeds.admin.uid,
      password: await encryptData(userSeeds.admin.pwd!),
    })
  expect(rootLogin.status).toBe(200)
  expect(rootLogin.body.success).toBe(true)

  const userLogin = await requestUser
    .post('/api/account/login')
    .send({
      username: userSeeds.primaryuser.uid,
      password: await encryptData(userSeeds.primaryuser.pwd!),
    })
  expect(userLogin.status).toBe(200)
  expect(userLogin.body.success).toBe(true)
})

it('anonymous cannot access batch register endpoint', async () => {
  const res = await requestAnon
    .post('/api/admin/users/batch-register')
    .send([ { username: 'batchanon1', password: 'StrongPwd123' } ])

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('non-root user cannot access batch register endpoint', async () => {
  const res = await requestUser
    .post('/api/admin/users/batch-register')
    .send([ { username: 'batchuser1', password: 'StrongPwd123' } ])

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('root can batch register with mixed valid and invalid users', async () => {
  const payload = [
    {
      username: 'batchstu001',
      password: 'StrongPwd123',
      nick: 'Batch Student 001',
    },
    { username: 'batchstu002', password: 'StrongPwd456' },
    { username: userSeeds.admin.uid, password: 'StrongPwd789' },
    { username: 'batchstu003', password: 'weak' },
  ]

  const res = await requestRoot
    .post('/api/admin/users/batch-register')
    .send(payload)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.total).toBe(4)
  expect(res.body.data.created).toBe(2)
  expect(res.body.data.failed).toBe(2)
  expect(Array.isArray(res.body.data.results)).toBe(true)

  const okUser = res.body.data.results.find((r: any) => r.username === 'batchstu001')
  expect(okUser).toBeTruthy()
  expect(okUser.success).toBe(true)

  const failUser = res.body.data.results.find((r: any) => r.username === userSeeds.admin.uid)
  expect(failUser).toBeTruthy()
  expect(failUser.success).toBe(false)

  const weakPwdUser = res.body.data.results.find((r: any) => r.username === 'batchstu003')
  expect(weakPwdUser).toBeTruthy()
  expect(weakPwdUser.success).toBe(false)
})

it('batch-registered users can login', async () => {
  const loginAgent = supertest.agent(server)
  const res = await loginAgent
    .post('/api/account/login')
    .send({
      username: 'batchstu001',
      password: await encryptData('StrongPwd123'),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('batch-registered user keeps optional profile fields', async () => {
  const res = await requestRoot.get('/api/admin/users/batchstu001')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.uid).toBe('batchstu001')
  expect(res.body.data.nick).toBe('Batch Student 001')
})

it('batch register rejects invalid payload', async () => {
  const res = await requestRoot
    .post('/api/admin/users/batch-register')
    .send([])

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

afterAll(() => {
  server.close()
})
