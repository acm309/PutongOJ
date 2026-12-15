import supertest from 'supertest'
import { expect, it } from 'vitest'
import app from '../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

it('fetch ranklist', async () => {
  const res = await request
    .get('/api/users/ranklist')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs).toBeTruthy()

  const list = res.body.data.docs
  for (let i = 1; i < list.length; i++) {
    if (
      list[i].solve > list[i - 1].solve
      || (
        list[i].solve === list[i - 1].solve
        && list[i].submit < list[i - 1].submit
      )
    ) {
      expect.fail('ranklist is not correctly sorted')
    }
  }
})

it('fetch ranklist filtered by group', async () => {
  const groups = await request.get('/api/group')
  const groupId = groups.body.data[0]?.id
  expect(typeof groupId).toBe('string')
  if (typeof groupId !== 'string') {
    return
  }

  const res = await request
    .get('/api/users/ranklist')
    .query({ group: groupId })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.docs).toBeTruthy()
})
