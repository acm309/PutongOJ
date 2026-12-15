import { UserPrivilege } from '@putong-oj/shared'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const requestRoot = supertest.agent(server)
const requestAdmin = supertest.agent(server)

const userRoot = userSeeds.admin
const userAdmin = userSeeds.toelevate
const userPrimary = userSeeds.primaryuser

beforeAll(async () => {
  let r = await requestRoot
    .post('/api/account/login')
    .send({
      username: userRoot.uid,
      password: await encryptData(userRoot.pwd!),
    })
  expect(r.status).toBe(200)

  r = await requestRoot
    .get('/api/account/profile')
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)
  expect(r.body.data.uid).toBe(userRoot.uid)
  expect(r.body.data.privilege).toBe(UserPrivilege.Root)
})

it.skip('fetch user list filter by privilege', async () => {
  const r = await requestRoot
    .get('/api/users/list?privilege=admin')
  expect(r.status).toBe(200)
  expect(Array.isArray(r.body.docs)).toBe(true)
  expect(r.body.docs.length > 0).toBe(true)
  const u = r.body.docs[0]
  expect(typeof u.uid).toBe('string')
  expect(typeof u.privilege).toBe('number')
  expect([ UserPrivilege.Admin, UserPrivilege.Root ].includes(u.privilege)).toBe(true)
})

it.skip('fetch user list filter by uid', async () => {
  const r = await requestRoot
    .get(`/api/users/list?type=uid&content=${userPrimary.uid}`)
  expect(r.status).toBe(200)
  expect(Array.isArray(r.body.docs)).toBe(true)
  expect(r.body.docs.length).toBe(1)
  const u = r.body.docs[0]
  expect(u.uid).toBe(userPrimary.uid)
})

it('update admin self\'s privilege', async () => {
  const r = await requestRoot
    .put(`/api/admin/users/${userRoot.uid}`)
    .send({ privilege: UserPrivilege.User })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
})

it('update user privilege to admin with root privilege', async () => {
  let r = await requestRoot
    .put(`/api/admin/users/${userAdmin.uid}`)
    .send({ privilege: UserPrivilege.Admin })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await requestAdmin
    .post('/api/account/login')
    .send({
      username: userAdmin.uid,
      password: await encryptData(userAdmin.pwd!),
    })
  expect(r.status).toBe(200)

  r = await requestAdmin
    .get('/api/account/profile')
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)
  expect(r.body.data.uid).toBe(userAdmin.uid)
  expect(r.body.data.privilege).toBe(UserPrivilege.Admin)
})

it('update user privilege with admin privilege', async () => {
  const r = await requestAdmin
    .put(`/api/admin/users/${userRoot.uid}`)
    .send({ privilege: UserPrivilege.User })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
})

it('update other user\'s info with admin privilege', async () => {
  const r = await requestAdmin
    .put(`/api/admin/users/${userPrimary.uid}`)
    .send({ motto: 'test' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  const r2 = await requestAdmin
    .get(`/api/users/${userPrimary.uid}`)
  expect(r2.status).toBe(200)
  expect(r2.body.data.motto).toBe('test')
})

afterAll(() => {
  server.close()
})
