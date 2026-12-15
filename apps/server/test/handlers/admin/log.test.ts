import supertest from 'supertest'
import { beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import logService from '../../../src/services/log.ts'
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

it('anonymous cannot access log endpoint', async () => {
  const res = await requestAnon.get('/api/admin/logs')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('non-admin user cannot access log endpoint', async () => {
  const res = await requestUser.get('/api/admin/logs')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('log events triggered by requests are persisted and queryable', async () => {
  // Flush the buffered writer so the login events reach MongoDB
  await logService.flush()

  const res = await requestRoot.get('/api/admin/logs')
    .query({ actor: userSeeds.admin.uid })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const { docs, total } = res.body.data
  // Earlier test files may have logged events for the same actor,
  // so assert presence instead of an exact count
  expect(total >= 1).toBe(true)
  expect(docs.length >= 1).toBe(true)
  expect(docs.some((doc: any) => doc.message === 'Logged in')).toBe(true)
  const loginDoc = docs.find((doc: any) => doc.message === 'Logged in')
  expect(loginDoc.actor.uid).toBe(userSeeds.admin.uid)
  expect(loginDoc.level).toBe('info')
  expect(typeof loginDoc.at === 'string').toBe(true)
  expect(loginDoc.at.length > 0).toBe(true)
  // 登录接口在 authn 之前创建会话，sessionId 由调用方传入
  expect(typeof loginDoc.sessionId === 'string').toBe(true)
  expect(loginDoc.sessionId.length > 0).toBe(true)
})

it('log endpoint filters by level', async () => {
  // Seed an error-level event so the assertion below is not vacuous
  logService.enqueue({
    at: new Date(),
    level: 'error',
    message: 'probe',
  })
  await logService.flush()

  const res = await requestRoot.get('/api/admin/logs')
    .query({ level: 'error' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.total >= 1).toBe(true)
  expect(res.body.data.docs.every((doc: any) => doc.level === 'error')).toBe(true)
})

it('log endpoint searches message case-insensitively', async () => {
  logService.enqueue({
    at: new Date(),
    level: 'info',
    message: 'probe background job alpha',
  })
  await logService.flush()

  const res = await requestRoot.get('/api/admin/logs')
    .query({ message: 'BACKGROUND JOB' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const { docs, total } = res.body.data
  expect(total >= 1).toBe(true)
  expect(docs.some((doc: any) => doc.message === 'probe background job alpha')).toBe(true)
})

it('log endpoint filters by request id and client ip', async () => {
  const source = await requestRoot.get('/api/admin/logs')
    .query({ actor: userSeeds.admin.uid, pageSize: 1 })
  const [ sample ] = source.body.data.docs
  expect(sample.requestId).toBeTruthy()

  const byRequestId = await requestRoot.get('/api/admin/logs')
    .query({ requestId: sample.requestId })
  expect(byRequestId.body.success).toBe(true)
  expect(byRequestId.body.data.docs.every((doc: any) => doc.requestId === sample.requestId)).toBe(true)

  const byClientIp = await requestRoot.get('/api/admin/logs')
    .query({ clientIp: sample.clientIp })
  expect(byClientIp.body.success).toBe(true)
  expect(byClientIp.body.data.docs.every((doc: any) => doc.clientIp === sample.clientIp)).toBe(true)
})

it('log endpoint rejects invalid query params', async () => {
  const res = await requestRoot.get('/api/admin/logs')
    .query({ level: 'critical' })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('mutations are logged', async () => {
  const create = await requestRoot.post('/api/admin/tags')
    .send({ name: 'log-probe', color: 'blue' })
  expect(create.status).toBe(200)
  expect(create.body.success).toBe(true)

  await logService.flush()

  const res = await requestRoot.get('/api/admin/logs')
    .query({ actor: userSeeds.admin.uid })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const doc = res.body.data.docs.find((item: any) => /^Created tag <[0-9a-f]{24}>$/.test(item.message))
  expect(doc).toBeTruthy()
  expect(doc.actor.uid).toBe(userSeeds.admin.uid)
})

it('log pagination returns consistent metadata', async () => {
  const res = await requestRoot.get('/api/admin/logs')
    .query({ pageSize: 2 })
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const { docs, limit, page } = res.body.data
  expect(limit).toBe(2)
  expect(page).toBe(1)
  expect(docs.length <= 2).toBe(true)
})
