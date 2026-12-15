import { Discussion } from '@putong-oj/db'
import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

async function getDiscussionIdByTitle (title: string) {
  const discussion = await Discussion.findOne({ title }).select({ _id: 1 }).lean()
  if (!discussion) {
    throw new Error(`Discussion not found: ${title}`)
  }
  return discussion._id.toString()
}

it('list discussions - should show public discussions only', async () => {
  const res = await request
    .get('/api/discussions')

  expect(res.status).toBe(200)
  expect(res.body.data).toBeTruthy()
  expect(Array.isArray(res.body.data.docs)).toBeTruthy()
  expect(typeof res.body.data.total === 'number').toBeTruthy()

  // Visitors should only see OpenDiscussion and PublicAnnouncement
  const visibleTypes = [ 1, 2 ] // OpenDiscussion, PublicAnnouncement
  for (const doc of res.body.data.docs) {
    expect(visibleTypes.includes(doc.type)).toBe(true)
    expect(doc.id).toBeTruthy()
    expect(doc.title).toBeTruthy()
    expect(doc.author).toBeTruthy()
    expect(doc.author.uid).toBeTruthy()
  }
})

it('list discussions with pagination', async () => {
  const res = await request
    .get('/api/discussions')
    .query({ page: 1, pageSize: 1 })

  expect(res.status).toBe(200)
  expect(res.body.data).toBeTruthy()
  expect(res.body.data.docs.length).toBe(1)
  expect(res.body.data.page === 1).toBeTruthy()
})

it('list discussions with sorting', async () => {
  const res = await request
    .get('/api/discussions')
    .query({ sortBy: 'createdAt', sort: -1 })

  expect(res.status).toBe(200)
  expect(res.body.data).toBeTruthy()
  expect(Array.isArray(res.body.data.docs)).toBeTruthy()
})

it('get specific public discussion', async () => {
  const discussionId = await getDiscussionIdByTitle('Welcome to the OJ Discussion Board')
  const res = await request
    .get(`/api/discussions/${discussionId}`)

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBe(discussionId)
  expect(res.body.data.title).toBeTruthy()
  expect(res.body.data.author).toBeTruthy()
  expect(Array.isArray(res.body.data.comments)).toBeTruthy()
  expect(res.body.data.isJury).toBe(false)

  // Should have at least one comment (initial content)
  expect(res.body.data.comments.length > 0).toBe(true)
  expect(res.body.data.comments[0].content).toBeTruthy()
  expect(res.body.data.comments[0].author).toBeTruthy()
})

it('get public announcement discussion', async () => {
  const discussionId = await getDiscussionIdByTitle('Important System Update')
  const res = await request
    .get(`/api/discussions/${discussionId}`)

  expect(res.status).toBe(200)
  expect(res.body.data.id).toBe(discussionId)
  expect(res.body.data.title).toBeTruthy()
})

it('cannot access private discussion as visitor', async () => {
  const discussionId = await getDiscussionIdByTitle('Private Question')
  const res = await request
    .get(`/api/discussions/${discussionId}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
  expect(res.body.message).toBeTruthy()
})

it('get non-existent discussion', async () => {
  const res = await request
    .get('/api/discussions/000000000000000000000000')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
  expect(res.body.message).toBeTruthy()
})

it('invalid discussion ID', async () => {
  const res = await request
    .get('/api/discussions/invalid')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
  expect(res.body.message).toBeTruthy()
})

it('cannot create discussion without login', async () => {
  const res = await request
    .post('/api/discussions')
    .send({
      type: 1,
      title: 'Test Discussion',
      content: 'Test content',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('cannot add comment without login', async () => {
  const discussionId = await getDiscussionIdByTitle('Welcome to the OJ Discussion Board')
  const res = await request
    .post(`/api/discussions/${discussionId}/comments`)
    .send({
      content: 'Test comment',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

afterAll(() => {
  server.close()
})
