import { Course } from '@putong-oj/db'
import { filterUnassigned } from '@putong-oj/shared'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const adminAgent = supertest.agent(server)
const userAgent = supertest.agent(server)

const now = Date.now()
const baseContest = {
  startsAt: new Date(now - 60_000).toISOString(),
  endsAt: new Date(now + 60 * 60_000).toISOString(),
  isHidden: false,
  isPublic: true,
}

const state = {
  publicContestId: 0,
  hiddenContestId: 0,
  courseContestId: 0,
  courseId: '',
}

beforeAll(async () => {
  const adminLogin = await adminAgent.post('/api/account/login').send({
    username: 'admin',
    password: await encryptData(deploy.adminInitPwd),
  })
  expect(adminLogin.body.success).toBe(true)

  const userLogin = await userAgent.post('/api/account/login').send({
    username: userSeeds.primaryuser.uid,
    password: await encryptData(userSeeds.primaryuser.pwd!),
  })
  expect(userLogin.body.success).toBe(true)

  const course = await Course.findOne({ name: 'Java Basics' })
  if (!course) {
    return expect.fail('Missing seeded course')
  }

  const [ publicContest, hiddenContest, courseContest ] = await Promise.all([
    adminAgent.post('/api/contests').send({ ...baseContest, title: 'Admin List Public Contest' }),
    adminAgent.post('/api/contests').send({ ...baseContest, title: 'Admin List Hidden Contest', isHidden: true }),
    adminAgent.post('/api/contests').send({ ...baseContest, title: 'Admin List Course Contest', course: course.id }),
  ])
  expect(publicContest.body.success).toBe(true)
  expect(hiddenContest.body.success).toBe(true)
  expect(courseContest.body.success).toBe(true)

  state.publicContestId = publicContest.body.data.contestId
  state.hiddenContestId = hiddenContest.body.data.contestId
  state.courseContestId = courseContest.body.data.contestId
  state.courseId = course.id
})

it('admin list includes hidden and course contests', async () => {
  const res = await adminAgent.get('/api/admin/contests').query({ title: 'Admin List' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.some((contest: any) => contest.contestId === state.publicContestId)).toBe(true)
  expect(res.body.data.docs.some((contest: any) => contest.contestId === state.hiddenContestId)).toBe(true)
  const courseContest = res.body.data.docs.find((contest: any) => contest.contestId === state.courseContestId)
  expect(courseContest).toBeTruthy()
  expect(courseContest.course.id).toBe(state.courseId)
  expect(courseContest.course.name).toBe('Java Basics')
})

it('admin list filters by visibility and course association', async () => {
  const hidden = await adminAgent.get('/api/admin/contests').query({ contestId: state.hiddenContestId, isHidden: true })
  expect(hidden.body.success).toBe(true)
  expect(hidden.body.data.total).toBe(1)
  expect(hidden.body.data.docs[0].isHidden).toBe(true)

  const noCourse = await adminAgent
    .get('/api/admin/contests')
    .query({ contestId: state.publicContestId, course: filterUnassigned })
  expect(noCourse.body.success).toBe(true)
  expect(noCourse.body.data.total).toBe(1)
  expect(noCourse.body.data.docs[0].course).toBe(null)

  const course = await adminAgent.get('/api/admin/contests').query({ contestId: state.courseContestId, course: state.courseId })
  expect(course.body.success).toBe(true)
  expect(course.body.data.total).toBe(1)
  expect(course.body.data.docs[0].course.id).toBe(state.courseId)
})

it('non-admin cannot access the admin contest list', async () => {
  const res = await userAgent.get('/api/admin/contests')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

afterAll(() => {
  server.close()
})
