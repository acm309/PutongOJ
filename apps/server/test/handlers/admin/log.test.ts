import test from 'ava'
import supertest from 'supertest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import logService from '../../../src/services/log.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()

const requestRoot = supertest.agent(server)
const requestUser = supertest.agent(server)
const requestAnon = supertest.agent(server)

test.before('Login root and normal user', async (t) => {
  const rootLogin = await requestRoot
    .post('/api/account/login')
    .send({
      username: userSeeds.admin.uid,
      password: await encryptData(userSeeds.admin.pwd!),
    })
  t.is(rootLogin.status, 200)
  t.true(rootLogin.body.success)

  const userLogin = await requestUser
    .post('/api/account/login')
    .send({
      username: userSeeds.primaryuser.uid,
      password: await encryptData(userSeeds.primaryuser.pwd!),
    })
  t.is(userLogin.status, 200)
  t.true(userLogin.body.success)
})

test('Anonymous cannot access log endpoint', async (t) => {
  const res = await requestAnon.get('/api/admin/logs')
  t.is(res.status, 200)
  t.false(res.body.success)
  t.is(res.body.code, 401)
})

test('Non-admin user cannot access log endpoint', async (t) => {
  const res = await requestUser.get('/api/admin/logs')
  t.is(res.status, 200)
  t.false(res.body.success)
  t.is(res.body.code, 403)
})

test.serial('Log events triggered by requests are persisted and queryable', async (t) => {
  // Flush the buffered writer so the login events reach MongoDB
  await logService.flush()

  const res = await requestRoot.get('/api/admin/logs')
    .query({ actor: userSeeds.admin.uid })
  t.is(res.status, 200)
  t.true(res.body.success)

  const { docs, total } = res.body.data
  // Earlier test files may have logged events for the same actor,
  // so assert presence instead of an exact count
  t.true(total >= 1)
  t.true(docs.length >= 1)
  t.true(docs.some((doc: any) => doc.message === 'Logged in'))
  const loginDoc = docs.find((doc: any) => doc.message === 'Logged in')
  t.is(loginDoc.actor.uid, userSeeds.admin.uid)
  t.is(loginDoc.level, 'info')
  t.true(typeof loginDoc.at === 'string')
  t.true(loginDoc.at.length > 0)
  // 登录接口在 authn 之前创建会话，sessionId 由调用方传入
  t.true(typeof loginDoc.sessionId === 'string')
  t.true(loginDoc.sessionId.length > 0)
})

test.serial('Log endpoint filters by level', async (t) => {
  // Seed an error-level event so the assertion below is not vacuous
  logService.enqueue({
    at: new Date(),
    level: 'error',
    message: 'probe',
  })
  await logService.flush()

  const res = await requestRoot.get('/api/admin/logs')
    .query({ level: 'error' })
  t.is(res.status, 200)
  t.true(res.body.success)
  t.true(res.body.data.total >= 1)
  t.true(res.body.data.docs.every((doc: any) => doc.level === 'error'))
})

test.serial('Log endpoint searches message case-insensitively', async (t) => {
  logService.enqueue({
    at: new Date(),
    level: 'info',
    message: 'probe background job alpha',
  })
  await logService.flush()

  const res = await requestRoot.get('/api/admin/logs')
    .query({ message: 'BACKGROUND JOB' })
  t.is(res.status, 200)
  t.true(res.body.success)

  const { docs, total } = res.body.data
  t.true(total >= 1)
  t.true(docs.some((doc: any) => doc.message === 'probe background job alpha'))
})

test.serial('Log endpoint filters by request id and client ip', async (t) => {
  const source = await requestRoot.get('/api/admin/logs')
    .query({ actor: userSeeds.admin.uid, pageSize: 1 })
  const [ sample ] = source.body.data.docs
  t.truthy(sample.requestId)

  const byRequestId = await requestRoot.get('/api/admin/logs')
    .query({ requestId: sample.requestId })
  t.true(byRequestId.body.success)
  t.true(byRequestId.body.data.docs.every((doc: any) => doc.requestId === sample.requestId))

  const byClientIp = await requestRoot.get('/api/admin/logs')
    .query({ clientIp: sample.clientIp })
  t.true(byClientIp.body.success)
  t.true(byClientIp.body.data.docs.every((doc: any) => doc.clientIp === sample.clientIp))
})

test.serial('Log endpoint rejects invalid query params', async (t) => {
  const res = await requestRoot.get('/api/admin/logs')
    .query({ level: 'critical' })
  t.is(res.status, 200)
  t.false(res.body.success)
  t.is(res.body.code, 400)
})

test.serial('Mutations are logged', async (t) => {
  const create = await requestRoot.post('/api/admin/tags')
    .send({ name: 'log-probe', color: 'blue' })
  t.is(create.status, 200)
  t.true(create.body.success)

  await logService.flush()

  const res = await requestRoot.get('/api/admin/logs')
    .query({ actor: userSeeds.admin.uid })
  t.is(res.status, 200)
  t.true(res.body.success)

  const doc = res.body.data.docs.find((item: any) => /^Created tag <[0-9a-f]{24}>$/.test(item.message))
  t.truthy(doc)
  t.is(doc.actor.uid, userSeeds.admin.uid)
})

test.serial('Log pagination returns consistent metadata', async (t) => {
  const res = await requestRoot.get('/api/admin/logs')
    .query({ pageSize: 2 })
  t.is(res.status, 200)
  t.true(res.body.success)

  const { docs, limit, page } = res.body.data
  t.is(limit, 2)
  t.is(page, 1)
  t.true(docs.length <= 2)
})
