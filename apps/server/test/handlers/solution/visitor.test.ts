import supertest from 'supertest'
import { afterAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

it('can not create solution without login', async () => {
  const res = await request
    .post('/api/status')
    .send({
      problem: 1000,
      language: 1,
      code: 'Anything you like',
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

it.skip('status list', async () => {
  const res = await request
    .get('/api/status/list')

  expect(res.status).toBe(200)
  expect(Array.isArray(res.body.list.docs)).toBe(true)

  expect(res.body.list.docs[0].sid).toBeTruthy()

  // without code
  expect(res.body.list.docs[0].code).toBeFalsy()
})

it('can not see solution without login', async () => {
  const res = await request
    .get('/api/status/1')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(401)
})

afterAll(() => {
  server.close()
})
