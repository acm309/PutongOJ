import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { Files, User } from '@putong-oj/db'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)
const otherRequest = supertest.agent(server)

const filepath = resolve(import.meta.dirname, '../utils.test.ts')
const content = fs.readFileSync(filepath, 'utf8')

let uploadedStorageKey: string | null = null

beforeAll(async () => {
  const user = await User.findOne({ uid: 'primaryuser' })
  expect(user).toBeTruthy()
  user!.storageQuota = 2 * 1024 * 1024
  await user!.save()

  const login = await request
    .post('/api/account/login')
    .send({
      username: 'primaryuser',
      password: await encryptData(userSeeds.primaryuser.pwd!),
    })
  expect(login.status).toBe(200)
  expect(login.body.success).toBe(true)
})

beforeAll(async () => {
  const login = await otherRequest
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })
  expect(login.status).toBe(200)
  expect(login.body.success).toBe(true)
})

// ─── Upload ────────────────────────────────────────────────────────────────

it('upload fails when no file is attached', async () => {
  const res = await request
    .post('/api/upload')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('upload fails when storage quota is 0', async () => {
  const user = await User.findOne({ uid: 'primaryuser' })
  expect(user).toBeTruthy()
  user!.storageQuota = 0
  await user!.save()

  const res = await request
    .post('/api/upload')
    .attach('image', filepath)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)

  // Restore quota
  user!.storageQuota = 2 * 1024 * 1024
  await user!.save()
})

it('upload succeeds with sufficient storage quota', async () => {
  const res = await request
    .post('/api/upload')
    .attach('image', filepath)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(typeof res.body.data.url).toBe('string')
  expect(typeof res.body.data.storageKey).toBe('string')
  expect(typeof res.body.data.sizeBytes).toBe('number')

  uploadedStorageKey = res.body.data.storageKey

  const record = await Files.findOne({ storageKey: uploadedStorageKey }).lean()
  expect(record).toBeTruthy()
  expect(record!.sizeBytes).toBe(Buffer.byteLength(content, 'utf8'))
})

// ─── List files ────────────────────────────────────────────────────────────

it('list files returns user\'s uploaded files', async () => {
  const res = await request
    .get('/api/files')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const { files, usage } = res.body.data
  expect(files).toBeTruthy()
  expect(Array.isArray(files.docs)).toBe(true)
  expect(files.docs.length > 0).toBe(true)

  const uploaded = files.docs.find((f: any) => f.storageKey === uploadedStorageKey)
  expect(uploaded).toBeTruthy()
  expect(uploaded.storageKey).toBe(uploadedStorageKey)
  expect(typeof uploaded.sizeBytes).toBe('number')

  expect(usage).toBeTruthy()
  expect(typeof usage.usedBytes).toBe('number')
  expect(typeof usage.storageQuota).toBe('number')
  expect(usage.usedBytes > 0).toBe(true)
})

it('list files supports pagination', async () => {
  const res = await request
    .get('/api/files?pageSize=1')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.files.docs.length).toBe(1)
  expect(res.body.data.files.limit).toBe(1)
})

it('list files fails with invalid query parameters', async () => {
  const res = await request
    .get('/api/files?page=invalid')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
})

// ─── Delete ────────────────────────────────────────────────────────────────

it('delete fails for non-existent storage key', async () => {
  const res = await request
    .delete('/api/files/____nonexistent____')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('delete fails when another user tries to delete the file', async () => {
  expect(uploadedStorageKey).toBeTruthy()

  // Upload a file as admin so primaryUser tries to delete admin's file
  const adminUpload = await otherRequest
    .post('/api/upload')
    .attach('image', filepath)
  expect(adminUpload.status).toBe(200)
  expect(adminUpload.body.success).toBe(true)
  const adminStorageKey = adminUpload.body.data.storageKey

  // primaryUser tries to delete admin's file - should be forbidden
  const res = await request
    .delete(`/api/files/${adminStorageKey}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('delete own file succeeds', async () => {
  expect(uploadedStorageKey).toBeTruthy()

  const res = await request
    .delete(`/api/files/${uploadedStorageKey}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const record = await Files.findOne({ storageKey: uploadedStorageKey }).lean()
  expect(record!.deletedAt).toBeTruthy()
})

it('deleted file no longer appears in listing', async () => {
  const res = await request
    .get('/api/files')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const found = res.body.data.files.docs.find((f: any) => f.storageKey === uploadedStorageKey)
  expect(found).toBeFalsy()
})

it('cannot delete the same file twice', async () => {
  expect(uploadedStorageKey).toBeTruthy()

  const res = await request
    .delete(`/api/files/${uploadedStorageKey}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

afterAll(() => {
  server.close()
})
