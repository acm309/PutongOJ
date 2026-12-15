import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { problemSeeds } from '../../seeds/problem.ts'

const server = app.listen()
const request = supertest.agent(server)

it('problem list', async () => {
  const res = await request
    .get('/api/problem')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(Array.isArray(res.body.data.list.docs)).toBeTruthy()
  expect(Array.isArray(res.body.data.solved)).toBeTruthy()

  if (res.body.data.list.docs.length > 0) {
    expect(res.body.data.list.docs[0].title).toBeTruthy()
    expect(res.body.data.list.docs[0].pid).toBeTruthy()
  }
})

it('problem find one', async () => {
  const res = await request
    .get('/api/problem/1001')

  expect(res.status).toBe(200)

  const n = problemSeeds.find(item => item.title === res.body.data.title)!

  for (const [ key, value ] of Object.entries(n)) {
    expect(res.body.data[key]).toEqual(value)
  }
})

it('problem should fail to find one', async () => {
  const res = await request
    .get('/api/problem/10000')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('pid is not a number', async () => {
  const res = await request
    .get('/api/problem/xx')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

afterAll(() => {
  server.close()
})
