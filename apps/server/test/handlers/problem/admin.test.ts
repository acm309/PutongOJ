import { Problem } from '@putong-oj/db'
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

  expect(login.status).toBe(200)
})

let createPid: number | null = null

it('create a new problem', async () => {
  const create = await request
    .post('/api/problem')
    .send({
      title: '比较大小',
      description: '本题要求将输入的任意3个整数从小到大输出。',
      input: '输入在一行中给出3个整数，其间以空格分隔。',
      output: '在一行中将3个整数从小到大输出，其间以“-&gt;”相连。',
      in: '4 2 8',
      out: '2->4->8',
    })

  expect(create.status).toBe(200)

  createPid = create.body.data.pid
})

it('update a problem', async () => {
  const update = await request
    .put(`/api/problem/${createPid}`)
    .send({
      title: '更新新建题目',
      description: '应该可以更新成功吧',
    })
  expect(update.status).toBe(200)

  const find = await request
    .get(`/api/problem/${createPid}`)

  expect(find.status).toBe(200)
  expect(find.body.data.title).toBe('更新新建题目')
  expect(find.body.data.description).toBe('应该可以更新成功吧')
})

it('delete a Problem', async () => {
  const del = await request
    .delete(`/api/problem/${createPid}`)
  expect(del.status).toBe(200)

  const find = await request
    .get(`/api/problem/${createPid}`)

  expect(find.status).toBe(200)
  expect(find.body.success).toBe(false)
  expect(find.body.code).toBe(404)

  const deletedProblem = await Problem.findOne({ pid: createPid }).select('deletedAt').lean()
  expect(deletedProblem?.deletedAt).toBeTruthy()

  const list = await request.get('/api/problem?page=-1')
  expect(list.status).toBe(200)
  expect(list.body.data.list.docs.some((problem: { pid: number }) => problem.pid === createPid)).toBe(false)
})

afterAll(() => {
  server.close()
})
