import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)

let createdGroupId = ''

beforeAll(async () => {
  const login = await request
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })

  expect(login.status).toBe(200)
})

it('create new group', async () => {
  const create = await request
    .post('/api/admin/groups')
    .send({
      name: '测试组2',
    })

  expect(create.status).toBe(200)
  expect(create.body.success).toBe(true)
  expect(typeof create.body.data.id).toBe('string')
  createdGroupId = create.body.data.id
})

it('update Group 2', async () => {
  const update = await request
    .put(`/api/admin/groups/${createdGroupId}`)
    .send({
      name: '测试组更新2',
    })
  expect(update.status).toBe(200)

  const updateMembers = await request
    .put(`/api/admin/groups/${createdGroupId}/members`)
    .send({
      members: [ 'admin' ],
    })
  expect(updateMembers.status).toBe(200)

  const find = await request
    .get(`/api/admin/groups/${createdGroupId}`)

  expect(find.status).toBe(200)
  expect(find.body.data.name).toBe('测试组更新2')
  expect(find.body.data.members).toEqual([ 'admin' ])

  const user = await request
    .get('/api/users/admin')

  expect(user.body.data.groups.some((group: any) => group.id === createdGroupId)).toBe(true)
})

it('update Group 2 -- update members', async () => {
  const user = userSeeds.primaryuser
  const update = await request
    .put(`/api/admin/groups/${createdGroupId}/members`)
    .send({
      members: [ user.uid ],
    })
  expect(update.status).toBe(200)

  const find = await request
    .get(`/api/admin/groups/${createdGroupId}`)

  expect(find.status).toBe(200)
  expect(find.body.data.name).toBe('测试组更新2')
  expect(find.body.data.members).toEqual([ user.uid ])

  let r = await request
    .get('/api/users/admin')

  expect(r.body.data.groups.some((group: any) => group.id === createdGroupId)).toBe(false)

  r = await request
    .get(`/api/users/${user.uid}`)

  expect(r.body.data.groups.some((group: any) => group.id === createdGroupId)).toBe(true)
})

it.skip('delete Group 2', async () => {
  const del = await request
    .delete(`/api/admin/groups/${createdGroupId}`)
  expect(del.status).toBe(200)

  const find = await request
    .get(`/api/admin/groups/${createdGroupId}`)

  expect(find.status).toBe(400)

  const user = await request
    .get('/api/users/admin')

  expect(user.body.data.groups.some((group: any) => group.id === createdGroupId)).toBe(false)
})

it('the length of group title should be greater than 3', async () => {
  const res = await request
    .post('/api/admin/groups')
    .send({
      name: '1',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('the length of group title should be less than 80', async () => {
  const res = await request
    .post('/api/admin/groups')
    .send({
      name: Array.from({ length: 50 }, (_, i) => `${i}`).join(''),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

afterAll(() => {
  server.close()
})
