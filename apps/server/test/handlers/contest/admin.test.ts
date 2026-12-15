import { Course } from '@putong-oj/db'
import { Language } from '@putong-oj/shared'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)
const userAgent = supertest.agent(server)

// ─── shared state ─────────────────────────────────────────────────────────────

let contestId: number | null = null
let courseContestId: number | null = null
let courseId: string | null = null

const now = Date.now()
const baseContest = {
  title: 'Admin Test Contest',
  startsAt: new Date(now - 60_000).toISOString(),
  endsAt: new Date(now + 5 * 60 * 60_000).toISOString(),
  isHidden: false,
  isPublic: true,
}

beforeAll(async () => {
  const login = await request
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })

  expect(login.status).toBe(200)
  expect(login.body.success).toBe(true)

  const userLogin = await userAgent
    .post('/api/account/login')
    .send({
      username: userSeeds.primaryuser.uid,
      password: await encryptData(userSeeds.primaryuser.pwd!),
    })

  expect(userLogin.status).toBe(200)
  expect(userLogin.body.success).toBe(true)
})

// ─── POST /api/contests ───────────────────────────────────────────────────────

it('create a contest', async () => {
  const res = await request
    .post('/api/contests')
    .send(baseContest)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(typeof res.body.data.contestId).toBe('number')

  contestId = res.body.data.contestId
})

it('create a course contest', async () => {
  const course = await Course.findOne({ name: 'Java Basics' })
  if (!course) {
    return expect.fail('Missing seeded course')
  }
  courseId = course.id

  const res = await request
    .post('/api/contests')
    .send({ ...baseContest, title: 'Admin Course Test Contest', course: course.id })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  courseContestId = res.body.data.contestId
})

it('create contest: missing required fields returns error', async () => {
  const res = await request
    .post('/api/contests')
    .send({ title: 'Incomplete' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('create contest: endsAt before startsAt returns error', async () => {
  const res = await request
    .post('/api/contests')
    .send({
      ...baseContest,
      title: 'Bad Time Contest',
      startsAt: new Date(now + 60 * 60_000).toISOString(),
      endsAt: new Date(now).toISOString(),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('create contest: title exceeding max length returns error', async () => {
  const res = await request
    .post('/api/contests')
    .send({
      ...baseContest,
      title: 'A'.repeat(201),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

// ─── GET /api/contests ────────────────────────────────────────────────────────

it('public list contains public contests but excludes course contests for admins', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }
  if (!courseContestId) { return expect.fail('No courseContestId from prior test') }

  const res = await request.get('/api/contests')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.some((c: any) => c.contestId === contestId)).toBe(true)
  expect(res.body.data.docs.some((c: any) => c.contestId === courseContestId)).toBe(false)
})

it('course list returns course contests through the course endpoint', async () => {
  if (!courseContestId) { return expect.fail('No courseContestId from prior test') }
  if (!courseId) { return expect.fail('No courseId from prior test') }

  const res = await request
    .get(`/api/course/${courseId}/contests`)
    .query({ title: 'Admin Course Test' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.some((c: any) => c.contestId === courseContestId)).toBe(true)
})

it('list contests: title filter works', async () => {
  const res = await request.get('/api/contests').query({ title: 'Admin Test' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.every((c: any) => c.title.includes('Admin Test'))).toBe(true)
})

// ─── GET /api/contests/:contestId ────────────────────────────────────────────

it('get contest detail: admin is jury', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request.get(`/api/contests/${contestId}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.contestId).toBe(contestId)
  expect(res.body.data.title).toBe(baseContest.title)
  expect(res.body.data.isJury).toBe(true)
  expect(res.body.data.allowedLanguages).toBe(null)
  expect(Array.isArray(res.body.data.problems)).toBe(true)
})

it('get non-existent contest returns 404', async () => {
  const res = await request.get('/api/contests/99999999')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

// ─── GET /api/contests/:contestId/configs ────────────────────────────────────

it('get contest config: returns full config', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request.get(`/api/contests/${contestId}/configs`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  const cfg = res.body.data
  expect(cfg.contestId).toBe(contestId)
  expect(typeof cfg.title).toBe('string')
  expect(Array.isArray(cfg.allowedUsers)).toBe(true)
  expect(Array.isArray(cfg.allowedGroups)).toBe(true)
  expect(Array.isArray(cfg.problems)).toBe(true)
  expect(cfg.allowedLanguages).toBe(null)
  expect(Array.isArray(cfg.ipWhitelist)).toBe(true)
  expect(typeof cfg.ipWhitelistEnabled).toBe('boolean')
})

it('update contest config: set allowed languages', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ allowedLanguages: [ Language.Cpp17, Language.Python ] })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request.get(`/api/contests/${contestId}/configs`)
  expect(verify.body.data.allowedLanguages).toEqual([ Language.Cpp17, Language.Python ])

  const detail = await request.get(`/api/contests/${contestId}`)
  expect(detail.body.data.allowedLanguages).toEqual([ Language.Cpp17, Language.Python ])
})

it('update contest config: clear allowed languages restriction', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ allowedLanguages: null })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request.get(`/api/contests/${contestId}/configs`)
  expect(verify.body.data.allowedLanguages).toBe(null)
})

it('update contest config: empty allowed languages returns error', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ allowedLanguages: [] })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

// ─── PUT /api/contests/:contestId/configs ────────────────────────────────────

it('update contest config: change title', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ title: 'Updated Admin Contest' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request.get(`/api/contests/${contestId}/configs`)
  expect(verify.body.data.title).toBe('Updated Admin Contest')
})

it('update contest config: set isPublic and isHidden', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ isPublic: false, isHidden: true })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request.get(`/api/contests/${contestId}/configs`)
  expect(verify.body.data.isPublic).toBe(false)
  expect(verify.body.data.isHidden).toBe(true)
})

it('update contest config: set IP whitelist', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({
      ipWhitelistEnabled: true,
      ipWhitelist: [
        { cidr: '127.0.0.0/8', comment: 'loopback' },
        { cidr: '10.0.0.0/8', comment: null },
      ],
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request.get(`/api/contests/${contestId}/configs`)
  expect(verify.body.data.ipWhitelistEnabled).toBe(true)
  expect(verify.body.data.ipWhitelist.length).toBe(2)
  expect(verify.body.data.ipWhitelist.some((e: any) => e.cidr === '127.0.0.0/8')).toBe(true)
})

it('update contest config: clear IP whitelist', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({
      ipWhitelistEnabled: false,
      ipWhitelist: [],
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request.get(`/api/contests/${contestId}/configs`)
  expect(verify.body.data.ipWhitelistEnabled).toBe(false)
  expect(verify.body.data.ipWhitelist.length).toBe(0)
})

it('update contest config: invalid payload returns error', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ title: 'A'.repeat(201) }) // title too long

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('update contest config: set allowEarlyExit to true', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ allowEarlyExit: true })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request.get(`/api/contests/${contestId}/configs`)
  expect(verify.body.data.allowEarlyExit).toBe(true)
})

it('update contest config: set allowEarlyExit to false', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ allowEarlyExit: false })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request.get(`/api/contests/${contestId}/configs`)
  expect(verify.body.data.allowEarlyExit ?? false).toBe(false)
})

// ─── GET /api/contests/:contestId/ranklist ────────────────────────────────────

it('get ranklist: returns array (admin/jury)', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request.get(`/api/contests/${contestId}/ranklist`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data)).toBe(true)
})

// ─── GET /api/contests/:contestId/solutions ──────────────────────────────────

it('find solutions (jury): returns paginated result', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request.get(`/api/contests/${contestId}/solutions`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data.docs)).toBe(true)
})

// ─── Contest participation status: admin is never blocked by IP ───────────────

it('get participation status: admin is jury, never ip-blocked', async () => {
  // Re-enable IP whitelist with an empty list to ensure non-admin gets blocked
  await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ ipWhitelistEnabled: true, ipWhitelist: [] })

  const res = await request.get(`/api/contests/${contestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.isJury).toBe(true)
  expect(res.body.data.isIpBlocked).toBe(false) // admin/jury is never blocked

  // Restore
  await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ ipWhitelistEnabled: false, ipWhitelist: [] })
})

it('list participants: jury can see approved participant', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  await request
    .put(`/api/contests/${contestId}/configs`)
    .send({ isPublic: true, isHidden: false, ipWhitelistEnabled: false, ipWhitelist: [] })

  const joinRes = await userAgent
    .post(`/api/contests/${contestId}/participation`)
    .send({})
  expect(joinRes.body.success).toBe(true)

  const res = await request
    .get(`/api/contests/${contestId}/participants`)
    .query({ status: 4 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.some((doc: any) => doc.username === userSeeds.primaryuser.uid)).toBe(true)
})

it('update participant status: jury can suspend participant', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const res = await request
    .put(`/api/contests/${contestId}/participants/${userSeeds.primaryuser.uid}`)
    .send({ status: 3 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request
    .get(`/api/contests/${contestId}/participants`)
    .query({ status: 3 })

  expect(verify.body.data.docs.some((doc: any) => {
    return doc.username === userSeeds.primaryuser.uid && doc.status === 3
  })).toBe(true)
})

it('update participant status: jury can set participant to EarlyExit', async () => {
  if (!contestId) { return expect.fail('No contestId from prior test') }

  // First restore user to Approved
  await request
    .put(`/api/contests/${contestId}/participants/${userSeeds.primaryuser.uid}`)
    .send({ status: 4 })

  const res = await request
    .put(`/api/contests/${contestId}/participants/${userSeeds.primaryuser.uid}`)
    .send({ status: 5 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const verify = await request
    .get(`/api/contests/${contestId}/participants`)
    .query({ status: 5 })

  expect(verify.body.data.docs.some((doc: any) => {
    return doc.username === userSeeds.primaryuser.uid && doc.status === 5
  })).toBe(true)
})

afterAll(() => {
  server.close()
})
