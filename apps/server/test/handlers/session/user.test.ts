import { UserPrivilege } from '@putong-oj/shared'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'

const server = app.listen()
const request = supertest.agent(server)

beforeAll(async () => {
  const res = await request
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })
  expect(res.status).toBe(200)
})

it('get session profile', async () => {
  const res = await request
    .get('/api/account/profile')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.uid).toBe('admin')
  expect(res.body.data.privilege).toBe(UserPrivilege.Root)
})

it('user logout', async () => {
  let res = await request.post('/api/account/logout')

  expect(res.status).toBe(200)

  // after loging out, users can not update his/her info
  res = await request
    .get('/api/account/profile')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.data).toBe(null)
})

afterAll(() => {
  server.close()
})
