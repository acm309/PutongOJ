import { Discussion } from '@putong-oj/db'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)

const admin = userSeeds.admin

async function getDiscussionIdByTitle (title: string) {
  const discussion = await Discussion.findOne({ title }).select({ _id: 1 }).lean()
  if (!discussion) {
    throw new Error(`Discussion not found: ${title}`)
  }
  return discussion._id.toString()
}

beforeAll(async () => {
  const login = await request
    .post('/api/account/login')
    .send({
      username: admin.uid,
      password: await encryptData(admin.pwd!),
    })

  expect(login.status).toBe(200)
})

it('admin can see all discussions including private ones', async () => {
  const res = await request
    .get('/api/discussions')

  expect(res.status).toBe(200)
  expect(res.body.data).toBeTruthy()
  expect(Array.isArray(res.body.data.docs)).toBeTruthy()

  // Admin should see all types including private clarifications
  const types = res.body.data.docs.map((d: any) => d.type)
  // Should include at least OpenDiscussion (1), PublicAnnouncement (2), and PrivateClarification (3)
  expect(types.includes(1)).toBe(true)
  expect(types.includes(2)).toBe(true)
  expect(types.includes(3)).toBe(true)
})

it('admin can access any private discussion', async () => {
  const discussionId = await getDiscussionIdByTitle('Private Question')
  const res = await request
    .get(`/api/discussions/${discussionId}`)

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBe(discussionId)
  expect(res.body.data.title).toBeTruthy()
  expect(res.body.data.isJury).toBe(true) // Admin should be marked as jury
})

it('admin can create public announcement', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 2, // PublicAnnouncement
      title: 'Admin Announcement',
      content: 'This is an important announcement',
    })

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBeTruthy()

  // Verify the created announcement
  const getRes = await request
    .get(`/api/discussions/${res.body.data.id}`)

  expect(getRes.status).toBe(200)
  expect(getRes.body.data.type).toBe(2)
  expect(getRes.body.data.title).toBe('Admin Announcement')
})

it('admin can add comment to announcement', async () => {
  const discussionId = await getDiscussionIdByTitle('Important System Update')
  const res = await request
    .post(`/api/discussions/${discussionId}/comments`)
    .send({
      content: 'Admin comment on announcement',
    })

  expect(res.status).toBe(200)

  // Verify comment was added
  const getRes = await request
    .get(`/api/discussions/${discussionId}`)

  expect(getRes.status).toBe(200)
  const comments = getRes.body.data.comments
  const lastComment = comments.at(-1)
  expect(lastComment.content).toBe('Admin comment on announcement')
})

it('admin can create open discussion', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 1, // OpenDiscussion
      title: 'Admin Discussion',
      content: 'Discussion created by admin',
    })

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBeTruthy()
})

it('admin can create private clarification', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 3, // PrivateClarification
      title: 'Admin Private Question',
      content: 'Private question from admin',
    })

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBeTruthy()
})

it('admin can create discussion with problem reference', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 1,
      title: 'Admin Question about Problem',
      problem: 1001,
      content: 'Question about problem 1001',
    })

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBeTruthy()

  const getRes = await request
    .get(`/api/discussions/${res.body.data.id}`)

  expect(getRes.status).toBe(200)
  expect(getRes.body.data.problem).toBeTruthy()
  expect(getRes.body.data.problem.pid).toBe(1001)
})

it('admin sees isJury=true for discussions', async () => {
  const discussionId = await getDiscussionIdByTitle('Welcome to the OJ Discussion Board')
  const res = await request
    .get(`/api/discussions/${discussionId}`)

  expect(res.status).toBe(200)
  expect(res.body.data.isJury).toBe(true)
})

afterAll(() => {
  server.close()
})
