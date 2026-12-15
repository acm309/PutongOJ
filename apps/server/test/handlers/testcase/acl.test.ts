import path from 'node:path'
import fse from 'fs-extra'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy, status } from '../../../src/utils/constants.ts'

const server = app.listen()
const adminRequest = supertest.agent(server)
const userRequest = supertest.agent(server)

let reservedPid: number | null = null
let availablePid: number | null = null
let availableTestcaseUuid: string | null = null

beforeAll(async () => {
  const adminLogin = await adminRequest.post('/api/account/login').send({
    username: 'admin',
    password: await encryptData(deploy.adminInitPwd),
  })
  expect(adminLogin.status).toBe(200)

  const userLogin = await userRequest.post('/api/account/login').send({
    username: 'primaryuser',
    password: await encryptData('testtest'),
  })
  expect(userLogin.status).toBe(200)
})

beforeAll(async () => {
  const reserved = await adminRequest.post('/api/problem').send({
    title: 'Testcase Authorization Reserved Problem',
    description: 'Used for hidden problem authorization checks.',
    input: 'Input',
    output: 'Output',
    in: '1',
    out: '1',
  })

  expect(reserved.status).toBe(200)
  expect(reserved.body.data.pid).toBeTruthy()
  reservedPid = reserved.body.data.pid

  const available = await adminRequest.post('/api/problem').send({
    title: 'Testcase Authorization Available Problem',
    description: 'Used for non-owner authorization checks.',
    input: 'Input',
    output: 'Output',
    in: '1 2',
    out: '3',
    status: status.Available,
  })

  expect(available.status).toBe(200)
  expect(available.body.data.pid).toBeTruthy()
  availablePid = available.body.data.pid

  const created = await adminRequest
    .post(`/api/problem/${availablePid}/testcases`)
    .send({ in: 'secret input data', out: 'secret output data' })

  expect(created.status).toBe(200)
  expect(Array.isArray(created.body.data)).toBe(true)
  expect(created.body.data.length).toBe(1)
  availableTestcaseUuid = created.body.data[0].uuid
})

it('regular user can view available problem metadata', async () => {
  const res = await userRequest.get(`/api/problem/${availablePid}`)

  expect(res.status).toBe(200)
  expect(res.body.data.pid ?? res.body.data.title).toBeTruthy()
})

it('list testcases on reserved problem is denied with 404', async () => {
  const res = await userRequest.get(`/api/problem/${reservedPid}/testcases`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('create testcase on reserved problem is denied with 404', async () => {
  const res = await userRequest
    .post(`/api/problem/${reservedPid}/testcases`)
    .send({ in: '1 2\n', out: '3\n' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('export testcases on reserved problem is denied with 404', async () => {
  const res = await userRequest.get(`/api/problem/${reservedPid}/testcases/export`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('get testcase content on reserved problem is denied with 404', async () => {
  expect(availableTestcaseUuid).toBeTruthy()
  const res = await userRequest.get(
    `/api/problem/${reservedPid}/testcases/${availableTestcaseUuid}.in`,
  )

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('remove testcase on reserved problem is denied with 404', async () => {
  expect(availableTestcaseUuid).toBeTruthy()
  const res = await userRequest.delete(
    `/api/problem/${reservedPid}/testcases/${availableTestcaseUuid}`,
  )

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('list testcases on available problem is denied with 403 for non-owner', async () => {
  const res = await userRequest.get(`/api/problem/${availablePid}/testcases`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('create testcase on available problem is denied with 403 for non-owner', async () => {
  const res = await userRequest
    .post(`/api/problem/${availablePid}/testcases`)
    .send({ in: 'foo\n', out: 'bar\n' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('export testcases on available problem is denied with 403 for non-owner', async () => {
  const res = await userRequest.get(`/api/problem/${availablePid}/testcases/export`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('get testcase content on available problem is denied with 403 for non-owner', async () => {
  expect(availableTestcaseUuid).toBeTruthy()
  const res = await userRequest.get(
    `/api/problem/${availablePid}/testcases/${availableTestcaseUuid}.in`,
  )

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('get testcase output on available problem is denied with 403 for non-owner', async () => {
  expect(availableTestcaseUuid).toBeTruthy()
  const res = await userRequest.get(
    `/api/problem/${availablePid}/testcases/${availableTestcaseUuid}.out`,
  )

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('remove testcase on available problem is denied with 403 for non-owner', async () => {
  expect(availableTestcaseUuid).toBeTruthy()
  const res = await userRequest.delete(
    `/api/problem/${availablePid}/testcases/${availableTestcaseUuid}`,
  )

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('admin can still export testcases', async () => {
  const res = await adminRequest.get(`/api/problem/${availablePid}/testcases/export`)

  expect(res.status).toBe(200)
  expect(res.type).toBe('application/zip')
})

it('admin can still get testcase content', async () => {
  expect(availableTestcaseUuid).toBeTruthy()
  const res = await adminRequest.get(
    `/api/problem/${availablePid}/testcases/${availableTestcaseUuid}.in`,
  )

  expect(res.status).toBe(200)
  expect(res.type).toBe('text/plain')
  expect(res.text).toBe('secret input data')
})

afterAll(async () => {
  if (reservedPid) {
    await adminRequest.delete(`/api/problem/${reservedPid}`)

    const reservedDir = path.resolve(import.meta.dirname, `../../../data/${reservedPid}`)
    if (fse.existsSync(reservedDir)) {
      await fse.remove(reservedDir)
    }
  }
  if (availablePid) {
    await adminRequest.delete(`/api/problem/${availablePid}`)

    const testDir = path.resolve(import.meta.dirname, `../../../data/${availablePid}`)
    if (fse.existsSync(testDir)) {
      await fse.remove(testDir)
    }
  }

  server.close()
})
