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

  if (login.status !== 200) {
    throw new Error(`Admin login failed with status ${login.status}`)
  }
})

it('admin can create a post with default flags', async () => {
  const res = await request
    .post('/api/admin/posts')
    .send({ title: 'Admin Create Default Flags' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.slug).toBeTruthy()

  const slug = res.body.data.slug as string
  const find = await request.get(`/api/admin/posts/${slug}`)

  expect(find.status).toBe(200)
  expect(find.body.success).toBe(true)
  expect(find.body.data.title).toBe('Admin Create Default Flags')
  expect(find.body.data.content).toBe('')
  expect(find.body.data.isPublished).toBe(false)
  expect(find.body.data.isPinned).toBe(false)
  expect(find.body.data.isHidden).toBe(false)
})

it('admin can update isPublished, isPinned, and isHidden', async () => {
  const create = await request
    .post('/api/admin/posts')
    .send({ title: 'Admin Update Flags' })

  expect(create.status).toBe(200)
  expect(create.body.success).toBe(true)
  const slug = create.body.data.slug as string

  const update = await request
    .put(`/api/admin/posts/${slug}`)
    .send({
      isPublished: true,
      isPinned: true,
      isHidden: true,
      title: 'Admin Update Flags Updated',
      content: 'Updated content',
    })

  expect(update.status).toBe(200)
  expect(update.body.success).toBe(true)

  const find = await request.get(`/api/admin/posts/${slug}`)
  expect(find.status).toBe(200)
  expect(find.body.success).toBe(true)
  expect(find.body.data.title).toBe('Admin Update Flags Updated')
  expect(find.body.data.content).toBe('Updated content')
  expect(find.body.data.isPublished).toBe(true)
  expect(find.body.data.isPinned).toBe(true)
  expect(find.body.data.isHidden).toBe(true)
})

it('admin list includes hidden and unpublished posts', async () => {
  const visiblePublished = await request.post('/api/admin/posts').send({ title: 'Admin List Visible Published' })
  const hiddenPublished = await request.post('/api/admin/posts').send({ title: 'Admin List Hidden Published' })
  const visibleDraft = await request.post('/api/admin/posts').send({ title: 'Admin List Visible Draft' })

  expect(visiblePublished.status).toBe(200)
  expect(visiblePublished.body.success).toBe(true)
  expect(hiddenPublished.status).toBe(200)
  expect(hiddenPublished.body.success).toBe(true)
  expect(visibleDraft.status).toBe(200)
  expect(visibleDraft.body.success).toBe(true)

  const visiblePublishedSlug = visiblePublished.body.data.slug as string
  const hiddenPublishedSlug = hiddenPublished.body.data.slug as string
  const visibleDraftSlug = visibleDraft.body.data.slug as string

  await request.put(`/api/admin/posts/${visiblePublishedSlug}`).send({
    isPublished: true,
    isHidden: false,
    isPinned: true,
  })
  await request.put(`/api/admin/posts/${hiddenPublishedSlug}`).send({
    isPublished: true,
    isHidden: true,
  })
  await request.put(`/api/admin/posts/${visibleDraftSlug}`).send({
    isPublished: false,
    isHidden: false,
  })

  const list = await request.get('/api/admin/posts')
  expect(list.status).toBe(200)
  expect(list.body.success).toBe(true)

  const docs = list.body.data.docs as Array<{ slug: string, isPublished: boolean, isPinned: boolean, isHidden: boolean }>
  const bySlug = new Map(docs.map(doc => [ doc.slug, doc ]))

  expect(bySlug.get(visiblePublishedSlug)).toBeTruthy()
  expect(bySlug.get(hiddenPublishedSlug)).toBeTruthy()
  expect(bySlug.get(visibleDraftSlug)).toBeTruthy()

  expect(bySlug.get(visiblePublishedSlug)?.isPublished).toBe(true)
  expect(bySlug.get(visiblePublishedSlug)?.isPinned).toBe(true)
  expect(bySlug.get(visiblePublishedSlug)?.isHidden).toBe(false)

  expect(bySlug.get(hiddenPublishedSlug)?.isPublished).toBe(true)
  expect(bySlug.get(hiddenPublishedSlug)?.isHidden).toBe(true)

  expect(bySlug.get(visibleDraftSlug)?.isPublished).toBe(false)
  expect(bySlug.get(visibleDraftSlug)?.isHidden).toBe(false)

  const hiddenOnly = await request.get('/api/admin/posts').query({ isHidden: true })
  expect(hiddenOnly.status).toBe(200)
  expect(hiddenOnly.body.success).toBe(true)
  const hiddenDocs = hiddenOnly.body.data.docs as Array<{ slug: string }>
  expect(hiddenDocs.some(doc => doc.slug === hiddenPublishedSlug)).toBe(true)
  expect(hiddenDocs.some(doc => doc.slug === visiblePublishedSlug)).toBe(false)

  const titleSearch = await request.get('/api/admin/posts').query({ title: 'Visible Draft' })
  expect(titleSearch.status).toBe(200)
  expect(titleSearch.body.success).toBe(true)
  const titleDocs = titleSearch.body.data.docs as Array<{ slug: string }>
  expect(titleDocs.some(doc => doc.slug === visibleDraftSlug)).toBe(true)
})

it('admin root can delete a post', async () => {
  const create = await request
    .post('/api/admin/posts')
    .send({ title: 'Admin Delete Post' })

  expect(create.status).toBe(200)
  expect(create.body.success).toBe(true)
  const slug = create.body.data.slug as string

  const del = await request.delete(`/api/admin/posts/${slug}`)
  expect(del.status).toBe(200)
  expect(del.body.success).toBe(true)

  const find = await request.get(`/api/admin/posts/${slug}`)
  expect(find.status).toBe(200)
  expect(find.body.success).toBe(false)
  expect(find.body.code).toBe(404)
})

it('admin cannot update post to a duplicate slug', async () => {
  const first = await request.post('/api/admin/posts').send({ title: 'Duplicate Slug A' })
  const second = await request.post('/api/admin/posts').send({ title: 'Duplicate Slug B' })

  expect(first.status).toBe(200)
  expect(first.body.success).toBe(true)
  expect(second.status).toBe(200)
  expect(second.body.success).toBe(true)

  const firstSlug = first.body.data.slug as string
  const secondSlug = second.body.data.slug as string

  const update = await request
    .put(`/api/admin/posts/${secondSlug}`)
    .send({ slug: firstSlug })

  expect(update.status).toBe(200)
  expect(update.body.success).toBe(false)
  expect(update.body.code).toBe(400)
})

it('admin update on missing post returns not found', async () => {
  const res = await request
    .put('/api/admin/posts/non-existent-slug')
    .send({ title: 'Does not matter' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('admin delete on missing post returns not found', async () => {
  const res = await request.delete('/api/admin/posts/non-existent-slug')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('admin create fails with invalid payload', async () => {
  const res = await request
    .post('/api/admin/posts')
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

afterAll(() => {
  server.close()
})
