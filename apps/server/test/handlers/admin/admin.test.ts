import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()

/** Authenticated admin session */
const requestAdmin = supertest.agent(server)

/** Unauthenticated session (fresh agent, never logged in) */
const requestAnon = supertest.agent(server)

const adminUser = userSeeds.admin
const primaryUser = userSeeds.primaryuser
// Use kevin63 as the password-change target so we don't corrupt primaryUser's
// password and break the session-dependent tests that run after this file.
const pwdTestUser = userSeeds.kevin63

// Shared state updated by serial tests
let createdDiscussionId: string
let createdCommentId: string

// ─── Setup ─────────────────────────────────────────────────────────────────

beforeAll(async () => {
  const res = await requestAdmin
    .post('/api/account/login')
    .send({
      username: adminUser.uid,
      password: await encryptData(adminUser.pwd!),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

// ─── Access control ────────────────────────────────────────────────────────

it('unauthenticated user cannot access admin endpoints', async () => {
  const res = await requestAnon.get('/api/admin/users')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

// ─── findUsers ─────────────────────────────────────────────────────────────

it('find users', async () => {
  const res = await requestAdmin.get('/api/admin/users')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data).toBeTruthy()
  expect(Array.isArray(res.body.data.docs)).toBe(true)
  expect(res.body.data.docs.length > 0).toBe(true)

  const firstUser = res.body.data.docs[0]
  expect(typeof firstUser.uid).toBe('string')
  expect(typeof firstUser.privilege).toBe('number')
})

it('find users (pageSize)', async () => {
  const res = await requestAdmin.get('/api/admin/users?pageSize=1')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.length).toBe(1)
})

it('find users (keyword filter)', async () => {
  const res = await requestAdmin.get(`/api/admin/users?keyword=${adminUser.uid}`)
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data.docs)).toBe(true)
})

// ─── getUser ───────────────────────────────────────────────────────────────

it('get user detail', async () => {
  const res = await requestAdmin.get(`/api/admin/users/${adminUser.uid}`)
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.uid).toBe(adminUser.uid)
  expect(typeof res.body.data.privilege).toBe('number')
})

it('get user - fails for non-existent uid', async () => {
  const res = await requestAdmin.get('/api/admin/users/____no_such_user____')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

// ─── updateUserPassword ────────────────────────────────────────────────────

it('update user password - weak password rejected', async () => {
  // 'weak' is too short and not complex
  const encryptedPwd = await encryptData('weak')
  const res = await requestAdmin
    .put(`/api/admin/users/${pwdTestUser.uid}/password`)
    .send({ newPassword: encryptedPwd })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('update user password', async () => {
  const strongPwd = 'Adm1nStr0ng!'
  const encryptedPwd = await encryptData(strongPwd)
  const res = await requestAdmin
    .put(`/api/admin/users/${pwdTestUser.uid}/password`)
    .send({ newPassword: encryptedPwd })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('update user password - invalid base64 rejected', async () => {
  const res = await requestAdmin
    .put(`/api/admin/users/${pwdTestUser.uid}/password`)
    .send({ newPassword: 'not-valid-base64-!@#$' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('update user password - fails for non-existent user', async () => {
  const encryptedPwd = await encryptData('Adm1nStr0ng!')
  const res = await requestAdmin
    .put('/api/admin/users/____no_such_user____/password')
    .send({ newPassword: encryptedPwd })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

// ─── getUserOAuthConnections ────────────────────────────────────────────────

it('get user OAuth connections', async () => {
  const res = await requestAdmin.get(`/api/admin/users/${adminUser.uid}/oauth`)
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  // Result should be a record (object)
  expect(typeof res.body.data).toBe('object')
  expect(Array.isArray(res.body.data)).toBe(false)
})

// ─── findSolutions ─────────────────────────────────────────────────────────

it('find solutions', async () => {
  const res = await requestAdmin.get('/api/admin/solutions')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data).toBeTruthy()
  expect(Array.isArray(res.body.data.docs)).toBe(true)
})

it('find solutions (filter by user)', async () => {
  const res = await requestAdmin.get(`/api/admin/solutions?user=${primaryUser.uid}`)
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data.docs)).toBe(true)
  // Every returned solution should belong to primaryUser
  for (const doc of res.body.data.docs) {
    expect(doc.user.uid).toBe(primaryUser.uid)
  }
})

it('find solutions - fails with invalid query', async () => {
  // "problem" should be a number, pass a non-numeric string
  const res = await requestAdmin.get('/api/admin/solutions?problem=notanumber')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

// ─── exportSolutions ──────────────────────────────────────────────────────

it('export solutions', async () => {
  const res = await requestAdmin.get('/api/admin/solutions/export')
  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  // exportSolutions returns a flat array (not paginated)
  expect(Array.isArray(res.body.data)).toBe(true)
})

// ─── sendNotificationBroadcast ─────────────────────────────────────────────

it('send broadcast notification - fails without content', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ title: 'Only title, no content' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('send broadcast notification - fails without title', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ content: 'Only content, no title' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('send broadcast notification', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ title: 'System Notice', content: 'Maintenance at midnight' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('send broadcast notification - rejects a zero duration', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ title: 'Zero', content: 'Should be rejected', duration: 0 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('send broadcast notification - rejects a negative duration', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ title: 'Negative', content: 'Should be rejected', duration: -5 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('send broadcast notification - rejects an unknown severity', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ title: 'Bad severity', content: 'Should be rejected', severity: 'fatal' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('send broadcast notification - accepts a custom severity and duration', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ title: 'Maintenance', content: 'Maintenance at midnight', severity: 'warn', duration: 30 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('send broadcast notification - accepts an arbitrary positive duration', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ title: 'Seven', content: 'An unusual but valid duration', duration: 7 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('send broadcast notification - accepts a persistent notification', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/broadcast')
    .send({ title: 'Pinned notice', content: 'Please read carefully', severity: 'error', duration: null })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

// ─── sendNotificationUser ──────────────────────────────────────────────────

it('send user notification - fails for non-existent user', async () => {
  const res = await requestAdmin
    .post('/api/admin/notifications/users/____no_such_user____')
    .send({ title: 'Hi', content: 'Hello' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('send user notification', async () => {
  const res = await requestAdmin
    .post(`/api/admin/notifications/users/${adminUser.uid}`)
    .send({ title: 'Personal Notice', content: 'Hello admin!' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('send user notification - fails without required fields', async () => {
  const res = await requestAdmin
    .post(`/api/admin/notifications/users/${adminUser.uid}`)
    .send({ title: 'Missing content' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

// ─── updateDiscussion (admin-only endpoint) ────────────────────────────────

it('setup: create discussion for admin update tests', async () => {
  const res = await requestAdmin
    .post('/api/discussions')
    .send({
      type: 1, // OpenDiscussion
      title: 'Admin Update Target',
      content: 'This discussion will be updated via admin endpoint',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  createdDiscussionId = res.body.data.id
  expect(createdDiscussionId).toBeTruthy()
})

it('update discussion title and pinned', async () => {
  const res = await requestAdmin
    .put(`/api/admin/discussions/${createdDiscussionId}`)
    .send({ title: 'Updated Title', pinned: true })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  // Verify the title changed
  const verify = await requestAdmin.get(`/api/discussions/${createdDiscussionId}`)
  expect(verify.status).toBe(200)
  expect(verify.body.data.title).toBe('Updated Title')
  expect(verify.body.data.pinned).toBe(true)
})

it('update discussion type', async () => {
  const res = await requestAdmin
    .put(`/api/admin/discussions/${createdDiscussionId}`)
    .send({ type: 2 }) // PublicAnnouncement

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('update discussion - fails for invalid id', async () => {
  const res = await requestAdmin
    .put('/api/admin/discussions/0')
    .send({ title: 'Test' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('update discussion - fails for non-existent id', async () => {
  const res = await requestAdmin
    .put('/api/admin/discussions/000000000000000000000000')
    .send({ title: 'Ghost' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('update discussion - fails for non-existent author', async () => {
  const res = await requestAdmin
    .put(`/api/admin/discussions/${createdDiscussionId}`)
    .send({ author: '____no_such_user____' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('update discussion - fails for non-existent problem', async () => {
  const res = await requestAdmin
    .put(`/api/admin/discussions/${createdDiscussionId}`)
    .send({ problem: 99999999 })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('update discussion - set problem to null', async () => {
  const res = await requestAdmin
    .put(`/api/admin/discussions/${createdDiscussionId}`)
    .send({ problem: null })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

// ─── updateComment (admin-only endpoint) ──────────────────────────────────

it('setup: add a comment to use in admin comment tests', async () => {
  const res = await requestAdmin
    .post(`/api/discussions/${createdDiscussionId}/comments`)
    .send({ content: 'This comment will be hidden by admin' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  // Fetch the discussion to get the comment ID
  const disc = await requestAdmin.get(`/api/discussions/${createdDiscussionId}`)
  expect(disc.status).toBe(200)
  const comments = disc.body.data.comments
  expect(comments.length > 0).toBe(true)
  createdCommentId = comments.at(-1).id
  expect(createdCommentId).toBeTruthy()
  expect(createdCommentId).toMatch(/^[0-9a-f]{24}$/i)
})

it('update comment - hide', async () => {
  const res = await requestAdmin
    .put(`/api/admin/comments/${createdCommentId}`)
    .send({ hidden: true })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('update comment - unhide', async () => {
  const res = await requestAdmin
    .put(`/api/admin/comments/${createdCommentId}`)
    .send({ hidden: false })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('update comment - fails for invalid id', async () => {
  const res = await requestAdmin
    .put('/api/admin/comments/0')
    .send({ hidden: true })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

it('update comment - fails for non-existent id', async () => {
  const res = await requestAdmin
    .put('/api/admin/comments/507f1f77bcf86cd799439011')
    .send({ hidden: true })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

// ─── Teardown ──────────────────────────────────────────────────────────────

afterAll(() => {
  server.close()
})
