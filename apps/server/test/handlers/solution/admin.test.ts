import { JudgeStatus } from '@putong-oj/shared'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'

const server = app.listen()
const request = supertest.agent(server)

beforeAll(async () => {
  const login = await request
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })

  expect(login.status).toBe(200)
})

it('can see solution and similarity of other users', async () => {
  const res = await request
    .get('/api/status/4')

  expect(res.status).toBe(200)
  expect(res.body.data.similarity).toBeTruthy()
  expect(res.body.data.simSolution?.sid).toBeTruthy()
  expect(res.body.data.code).toBeTruthy()
})

it('push solution to rejudge', async () => {
  const res = await request
    .put('/api/status/3')
    .send({ judge: JudgeStatus.RejudgePending })

  expect(res.status).toBe(200)
})

afterAll(() => {
  server.close()
})
