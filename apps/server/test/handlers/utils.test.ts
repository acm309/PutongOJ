import supertest from 'supertest'
import { expect, it } from 'vitest'
import app from '../../src/app.ts'

const server = app.listen()
const request = supertest.agent(server)

it('server time', async () => {
  const res = await request
    .get('/api/servertime')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.serverTime).toBeTruthy()
  expect(Number.isInteger(res.body.data.serverTime)).toBeTruthy()
})

it.skip('website information', async () => {
  const res = await request
    .get('/api/website')

  expect(res.status).toBe(200)
  // expect(res.body.title).toBe(websiteConfig.title)
  // expect(res.body.buildSHA).toBe(websiteConfig.buildSHA)
  // expect(res.body.buildTime).toBe(websiteConfig.buildTime)
  expect(typeof res.body.apiPublicKey).toBe('string')
})
