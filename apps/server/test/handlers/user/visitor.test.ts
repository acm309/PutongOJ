import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)

const pwd = 'Aa@123456'

it('view user doesnt exist', async () => {
  const r = await request
    .get('/api/users/test23615')
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
  expect(r.body.code).toBe(404)
})

it.skip('fetch user list', async () => {
  const r = await request
    .get('/api/users/list')
  expect(r.status).toBe(200)
  expect(Array.isArray(r.body.docs)).toBe(true)
  expect(r.body.docs.length > 0).toBe(true)
  const u = r.body.docs[0]
  expect(typeof u.uid).toBe('string')
  expect(typeof u.privilege).toBe('number')
})

it.skip('fetch entire user list', async () => {
  const r = await request
    .get('/api/users/list?page=-1')
  expect(r.status).toBe(200)
  expect(Array.isArray(r.body.docs)).toBe(true)
  expect(r.body.docs.length > 0).toBe(true)
  expect(typeof r.body.total).toBe('number')
})

it('create user already exists', async () => {
  const res = await request
    .post('/api/account/register')
    .send({ username: userSeeds.admin.uid, password: await encryptData(pwd) })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('create user without uid', async () => {
  const res = await request
    .post('/api/account/register')
    .send({ password: await encryptData(pwd) })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('create user with uid not valid (char not allowed)', async () => {
  const res = await request
    .post('/api/account/register')
    .send({ username: 'admin@', password: await encryptData(pwd) })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('create user with uid not valid (too sort)', async () => {
  const res = await request
    .post('/api/account/register')
    .send({ username: 'hi', password: await encryptData(pwd) })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('create user with uid not valid (too long)', async () => {
  const res = await request
    .post('/api/account/register')
    .send({ username: 'a'.repeat(21), password: await encryptData(pwd) })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('create user without pwd', async () => {
  const res = await request
    .post('/api/account/register')
    .send({ username: 'test20810' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('create user with pwd not valid (too short)', async () => {
  const res = await request
    .post('/api/account/register')
    .send({ username: 'test17873', password: await encryptData('Aa@1') })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

it('create user with pwd not valid (too simple)', async () => {
  const res = await request
    .post('/api/account/register')
    .send({ username: 'test28699', password: await encryptData('12345678') })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

afterAll(() => {
  server.close()
})
