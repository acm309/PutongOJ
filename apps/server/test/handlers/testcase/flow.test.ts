import { randomUUID } from 'node:crypto'
import path from 'node:path'
import fse from 'fs-extra'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'

const server = app.listen()
const request = supertest.agent(server)

let testPid: number | null = null
let testcaseUuid: string | null = null

beforeAll(async () => {
  const login = await request.post('/api/account/login').send({
    username: 'admin',
    password: await encryptData(deploy.adminInitPwd),
  })

  expect(login.status).toBe(200)
})

beforeAll(async () => {
  const created = await request.post('/api/problem').send({
    title: 'Testcase Lifecycle Problem',
    description: 'Used to validate testcase CRUD and file behaviors.',
    input: 'Input description',
    output: 'Output description',
    in: '1 2',
    out: '3',
  })

  expect(created.status).toBe(200)
  expect(created.body.data.pid).toBeTruthy()
  testPid = created.body.data.pid
})

it('list is empty initially', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data)).toBe(true)
  expect(res.body.data.length).toBe(0)
})

it('create testcase succeeds with valid in/out', async () => {
  const res = await request
    .post(`/api/problem/${testPid}/testcases`)
    .send({ in: '1 2\n', out: '3\n' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data)).toBe(true)
  expect(res.body.data.length).toBe(1)
  expect(res.body.data[0].uuid).toBeTruthy()

  testcaseUuid = res.body.data[0].uuid

  const testDir = path.resolve(import.meta.dirname, `../../../data/${testPid}`)
  expect(fse.existsSync(path.resolve(testDir, `${testcaseUuid}.in`))).toBe(true)
  expect(fse.existsSync(path.resolve(testDir, `${testcaseUuid}.out`))).toBe(true)
})

it('create testcase fails with empty in/out', async () => {
  const res = await request
    .post(`/api/problem/${testPid}/testcases`)
    .send({ in: '', out: '' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('list returns created testcase', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data)).toBe(true)
  expect(res.body.data.length).toBe(1)
  expect(res.body.data[0].uuid).toBe(testcaseUuid)
})

it('get testcase input content', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases/${testcaseUuid}.in`)

  expect(res.status).toBe(200)
  expect(res.type).toBe('text/plain')
  expect(res.text).toBe('1 2\n')
})

it('get testcase output content', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases/${testcaseUuid}.out`)

  expect(res.status).toBe(200)
  expect(res.type).toBe('text/plain')
  expect(res.text).toBe('3\n')
})

it('get testcase fails with invalid file type', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases/${testcaseUuid}.txt`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('get testcase fails with invalid uuid format', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases/invalid-uuid.in`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('get testcase fails with non-existent uuid', async () => {
  const nonExistentUuid = randomUUID()
  const res = await request
    .get(`/api/problem/${testPid}/testcases/${nonExistentUuid}.in`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('export returns zip archive', async () => {
  const res = await request.get(`/api/problem/${testPid}/testcases/export`)

  expect(res.status).toBe(200)
  expect(res.type).toBe('application/zip')
  expect(res.header['content-disposition']).toBeTruthy()
  expect(res.header['content-disposition'].includes('attachment')).toBe(true)
  expect(res.header['content-disposition'].includes('.zip')).toBe(true)
  expect(res.body).toBeTruthy()
})

it('creating multiple testcases returns cumulative list', async () => {
  const res1 = await request
    .post(`/api/problem/${testPid}/testcases`)
    .send({ in: '5 10\n', out: '15\n' })

  expect(res1.status).toBe(200)
  expect(res1.body.success).toBe(true)
  expect(res1.body.data.length).toBe(2)

  const res2 = await request
    .post(`/api/problem/${testPid}/testcases`)
    .send({ in: '100 200\n', out: '300\n' })

  expect(res2.status).toBe(200)
  expect(res2.body.success).toBe(true)
  expect(res2.body.data.length).toBe(3)
})

it('remove testcase succeeds with valid uuid', async () => {
  const res = await request.delete(`/api/problem/${testPid}/testcases/${testcaseUuid}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data)).toBe(true)
  expect(res.body.data.length).toBe(2)

  const uuids = res.body.data.map((tc: any) => tc.uuid)
  expect(uuids.includes(testcaseUuid)).toBe(false)

  const testDir = path.resolve(import.meta.dirname, `../../../data/${testPid}`)
  expect(fse.existsSync(path.resolve(testDir, `${testcaseUuid}.in`))).toBe(true)
  expect(fse.existsSync(path.resolve(testDir, `${testcaseUuid}.out`))).toBe(true)
})

it('remove testcase fails with invalid uuid format', async () => {
  const res = await request.delete(`/api/problem/${testPid}/testcases/invalid-uuid`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

afterAll(async () => {
  if (testPid) {
    await request.delete(`/api/problem/${testPid}`)

    const testDir = path.resolve(import.meta.dirname, `../../../data/${testPid}`)
    if (fse.existsSync(testDir)) {
      await fse.remove(testDir)
    }
  }

  server.close()
})
