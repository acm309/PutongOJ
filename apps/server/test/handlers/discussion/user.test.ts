import { Discussion } from '@putong-oj/db'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)

const user = userSeeds.primaryuser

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
      username: user.uid,
      password: await encryptData(user.pwd!),
    })

  expect(login.status).toBe(200)
})

it('list discussions - logged in user sees more', async () => {
  const res = await request
    .get('/api/discussions')

  expect(res.status).toBe(200)
  expect(res.body.data).toBeTruthy()
  expect(Array.isArray(res.body.data.docs)).toBeTruthy()

  // User should see public discussions and their own private ones
  for (const doc of res.body.data.docs) {
    expect(doc.id).toBeTruthy()
    expect(doc.title).toBeTruthy()
  }
})

it('can access own private discussion', async () => {
  const discussionId = await getDiscussionIdByTitle('Private Question')
  const res = await request
    .get(`/api/discussions/${discussionId}`)

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBe(discussionId)
  expect(res.body.data.title).toBeTruthy()
})

it('cannot create open discussion as normal user', async () => {
  // Note: Current implementation requires admin/managed status for all public discussion types
  const res = await request
    .post('/api/discussions')
    .send({
      type: 1, // OpenDiscussion
      title: 'Test Discussion from User',
      content: 'This is a test discussion content',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('create private clarification', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 3, // PrivateClarification
      title: 'Private Question',
      content: 'This is a private question',
    })

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBeTruthy()
})

it('cannot create discussion with problem reference as normal user', async () => {
  // Note: Current implementation requires admin/managed status for OpenDiscussion type
  const res = await request
    .post('/api/discussions')
    .send({
      type: 1, // OpenDiscussion
      title: 'Question about Problem 1000',
      problem: 1000,
      content: 'I have a question about this problem',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('cannot create public announcement as normal user', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 2, // PublicAnnouncement
      title: 'Trying to create announcement',
      content: 'Should fail',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('create discussion with missing title', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 1,
      content: 'Content without title',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('create discussion with missing content', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 1,
      title: 'Title without content',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('add comment to open discussion', async () => {
  const discussionId = await getDiscussionIdByTitle('Welcome to the OJ Discussion Board')
  const res = await request
    .post(`/api/discussions/${discussionId}/comments`)
    .send({
      content: 'This is a test comment',
    })

  expect(res.status).toBe(200)

  // Verify comment was added
  const getRes = await request
    .get(`/api/discussions/${discussionId}`)

  expect(getRes.status).toBe(200)
  const comments = getRes.body.data.comments
  const lastComment = comments.at(-1)
  expect(lastComment.content).toBe('This is a test comment')
  expect(lastComment.author.uid).toBe(user.uid)
})

it('cannot add comment to announcement as normal user', async () => {
  const discussionId = await getDiscussionIdByTitle('Important System Update')
  const res = await request
    .post(`/api/discussions/${discussionId}/comments`)
    .send({
      content: 'Trying to comment on announcement',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('add comment with missing content', async () => {
  const discussionId = await getDiscussionIdByTitle('Welcome to the OJ Discussion Board')
  const res = await request
    .post(`/api/discussions/${discussionId}/comments`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('add comment to non-existent discussion', async () => {
  const res = await request
    .post('/api/discussions/000000000000000000000000/comments')
    .send({
      content: 'Comment on non-existent discussion',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('filter discussions by type', async () => {
  const res = await request
    .get('/api/discussions')
    .query({ type: 1 }) // OpenDiscussion only

  expect(res.status).toBe(200)
  expect(res.body.data).toBeTruthy()

  for (const doc of res.body.data.docs) {
    expect(doc.type).toBe(1)
  }
})

it('filter discussions by author', async () => {
  const res = await request
    .get('/api/discussions')
    .query({ author: 'admin' })

  expect(res.status).toBe(200)
  expect(res.body.data).toBeTruthy()

  for (const doc of res.body.data.docs) {
    expect(doc.author.uid).toBe('admin')
  }
})

afterAll(() => {
  server.close()
})
