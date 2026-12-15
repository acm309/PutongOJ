import { resolve } from 'node:path'
import { Files, User } from '@putong-oj/db'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()

/** Authenticated admin session */
const requestAdmin = supertest.agent(server)

/** Authenticated primary user session */
const requestUser = supertest.agent(server)

const filepath = resolve(import.meta.dirname, '../utils.test.ts')

let userStorageKey: string | null = null
let adminStorageKey: string | null = null

// ─── Setup ─────────────────────────────────────────────────────────────────

beforeAll(async () => {
  const res = await requestAdmin
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

beforeAll(async () => {
  const user = await User.findOne({ uid: 'primaryuser' })
  expect(user).toBeTruthy()
  user!.storageQuota = 2 * 1024 * 1024
  await user!.save()

  const login = await requestUser
    .post('/api/account/login')
    .send({
      username: 'primaryuser',
      password: await encryptData(userSeeds.primaryuser.pwd!),
    })

  expect(login.status).toBe(200)
  expect(login.body.success).toBe(true)
})

it('setup: upload a file as primary user', async () => {
  const res = await requestUser
    .post('/api/upload')
    .attach('image', filepath)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  userStorageKey = res.body.data.storageKey
  expect(userStorageKey).toBeTruthy()
})

it('setup: upload a file as admin', async () => {
  const res = await requestAdmin
    .post('/api/upload')
    .attach('image', filepath)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  adminStorageKey = res.body.data.storageKey
  expect(adminStorageKey).toBeTruthy()
})

// ─── Access control ────────────────────────────────────────────────────────

it('unauthenticated user cannot list admin files', async () => {
  const requestAnon = supertest(server)
  const res = await requestAnon.get('/api/admin/files')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it('non-admin user cannot list admin files', async () => {
  const res = await requestUser.get('/api/admin/files')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

// ─── findFiles (admin) ─────────────────────────────────────────────────────

it('admin can list all files', async () => {
  const res = await requestAdmin.get('/api/admin/files')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data).toBeTruthy()
  expect(Array.isArray(res.body.data.docs)).toBe(true)
  expect(res.body.data.docs.length > 0).toBe(true)
  expect(typeof res.body.data.total).toBe('number')
})

it('admin file listing includes files from all users', async () => {
  const res = await requestAdmin.get('/api/admin/files')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const storageKeys = res.body.data.docs.map((f: any) => f.storageKey)
  expect(storageKeys.includes(userStorageKey)).toBe(true)
  expect(storageKeys.includes(adminStorageKey)).toBe(true)
})

it('admin can filter files by uploader', async () => {
  const res = await requestAdmin.get('/api/admin/files?uploader=primaryuser')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data.docs)).toBe(true)

  const storageKeys = res.body.data.docs.map((f: any) => f.storageKey)
  expect(storageKeys.includes(userStorageKey)).toBe(true)
  // Admin's file should not appear in primaryuser's listing
  expect(storageKeys.includes(adminStorageKey)).toBe(false)
})

it('admin file filter returns uploader uid in each document', async () => {
  const res = await requestAdmin.get('/api/admin/files?uploader=primaryuser')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.length > 0).toBe(true)

  for (const doc of res.body.data.docs) {
    expect(doc.owner).toBe('primaryuser')
  }
})

it('admin file filter by non-existent uploader returns 404', async () => {
  const res = await requestAdmin.get('/api/admin/files?uploader=____no_such_user____')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('admin file listing supports pagination', async () => {
  const res = await requestAdmin.get('/api/admin/files?pageSize=1')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs.length).toBe(1)
  expect(res.body.data.limit).toBe(1)
})

it('admin file listing fails with invalid query parameters', async () => {
  const res = await requestAdmin.get('/api/admin/files?page=invalid')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

// ─── removeFile (admin) ────────────────────────────────────────────────────

it('admin delete fails for non-existent storage key', async () => {
  const res = await requestAdmin
    .delete('/api/admin/files/____nonexistent____')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('admin can delete a file uploaded by another user', async () => {
  expect(userStorageKey).toBeTruthy()

  const res = await requestAdmin
    .delete(`/api/admin/files/${userStorageKey}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const record = await Files.findOne({ storageKey: userStorageKey }).lean()
  expect(record!.deletedAt).toBeTruthy()
})

it('admin cannot delete an already-deleted file', async () => {
  expect(userStorageKey).toBeTruthy()

  const res = await requestAdmin
    .delete(`/api/admin/files/${userStorageKey}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('deleted file no longer appears in admin listing', async () => {
  const res = await requestAdmin.get('/api/admin/files')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const found = res.body.data.docs.find((f: any) => f.storageKey === userStorageKey)
  expect(found).toBeFalsy()
})

// ─── Teardown ──────────────────────────────────────────────────────────────

afterAll(() => {
  server.close()
})
