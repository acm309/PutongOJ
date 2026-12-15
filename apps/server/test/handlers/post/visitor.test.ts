import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'

const server = app.listen()
const adminRequest = supertest.agent(server)
const request = supertest.agent(server)

async function createAndUpdatePost (title: string, update: Record<string, any>) {
  const create = await adminRequest
    .post('/api/admin/posts')
    .send({ title })

  const slug = create.body.data.slug as string
  await adminRequest.put(`/api/admin/posts/${slug}`).send(update)
  return slug
}

let visiblePublishedSlug = ''
let hiddenPublishedSlug = ''
let visibleDraftSlug = ''
let hiddenDraftSlug = ''

beforeAll(async () => {
  const login = await adminRequest
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })

  if (login.status !== 200) {
    throw new Error(`Admin login failed with status ${login.status}`)
  }

  [ visiblePublishedSlug, hiddenPublishedSlug, visibleDraftSlug, hiddenDraftSlug ] = await Promise.all([
    createAndUpdatePost('Visitor Visible Published', { isPublished: true, isHidden: false }),
    createAndUpdatePost('Visitor Hidden Published', { isPublished: true, isHidden: true }),
    createAndUpdatePost('Visitor Visible Draft', { isPublished: false, isHidden: false }),
    createAndUpdatePost('Visitor Hidden Draft', { isPublished: false, isHidden: true }),
  ])
})

it('visitor list only shows published and non-hidden posts', async () => {
  const list = await request.get('/api/posts')

  expect(list.status).toBe(200)
  expect(list.body.success).toBe(true)

  const docs = list.body.data.docs as Array<{ slug: string, isPublished: boolean, isPinned: boolean, isHidden: boolean }>
  const bySlug = new Map(docs.map(doc => [ doc.slug, doc ]))

  expect(bySlug.get(visiblePublishedSlug)).toBeTruthy()
  expect(bySlug.get(hiddenPublishedSlug)).toBeFalsy()
  expect(bySlug.get(visibleDraftSlug)).toBeFalsy()
  expect(bySlug.get(hiddenDraftSlug)).toBeFalsy()
})

it('visitor can access published post by slug even if hidden', async () => {
  const res = await request.get(`/api/posts/${hiddenPublishedSlug}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.isHidden).toBe(true)
})

it('visitor cannot access unpublished post by slug', async () => {
  const res = await request.get(`/api/posts/${visibleDraftSlug}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('visitor cannot create post', async () => {
  const res = await request
    .post('/api/admin/posts')
    .send({
      title: 'Unauthorized Post',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('visitor cannot update post', async () => {
  const res = await request
    .put(`/api/admin/posts/${visiblePublishedSlug}`)
    .send({
      title: 'Unauthorized Update',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('visitor cannot delete post', async () => {
  const res = await request
    .delete(`/api/admin/posts/${visiblePublishedSlug}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

afterAll(() => {
  server.close()
})
