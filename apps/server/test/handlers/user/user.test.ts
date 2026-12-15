import { OAuth, User } from '@putong-oj/db'
import { ErrorCode, OAuthProvider, UserPrivilege } from '@putong-oj/shared'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'

const server = app.listen()
const request = supertest.agent(server)

const uid = 'test18315'
const pwd = 'Aa@123456'
const newPwd = 'Aa@654321'
const mail = 'account@example.com'

beforeAll(async () => {
  let r = await request
    .post('/api/account/register')
    .send({ username: uid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)

  r = await request
    .post('/api/account/login')
    .send({ username: uid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)

  r = await request
    .get('/api/account/profile')
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)
  expect(r.body.data.uid).toBe(uid)
  expect(r.body.data.privilege).toBe(UserPrivilege.User)
  expect(r.body.data.verified).toBe(false)

  // Newly registered users are unverified; mark this one as verified so that
  // the profile-update tests below can exercise fields gated by verification.
  await User.updateOne({ uid }, { $set: { verified: true } })
})

it('update user with nick not valid (too long)', async () => {
  const r = await request
    .put('/api/account/profile')
    .send({ nick: 'a'.repeat(31) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
})

it('update user\'s nick then clear', async () => {
  let r = await request
    .put('/api/account/profile')
    .send({ nick: 'test20424' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await request
    .get(`/api/users/${uid}`)
  expect(r.status).toBe(200)
  expect(r.body.data.nick).toBe('test20424')

  r = await request
    .put('/api/account/profile')
    .send({ nick: '' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await request
    .get(`/api/users/${uid}`)
  expect(r.status).toBe(200)
  expect(r.body.data.nick).toBe('')
})

it('update user with motto not valid (too long)', async () => {
  const r = await request
    .put('/api/account/profile')
    .send({ motto: 'a'.repeat(301) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
})

it('update user\'s motto then clear', async () => {
  let r = await request
    .put('/api/account/profile')
    .send({ motto: 'test19025' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await request
    .get(`/api/users/${uid}`)
  expect(r.status).toBe(200)
  expect(r.body.data.motto).toBe('test19025')

  r = await request
    .put('/api/account/profile')
    .send({ motto: '' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await request
    .get(`/api/users/${uid}`)
  expect(r.status).toBe(200)
  expect(r.body.data.motto).toBe('')
})

it('unverified user cannot update gated profile fields', async () => {
  const unverifiedUid = 'testunverified'
  const requestUnverified = supertest.agent(server)

  let r = await requestUnverified
    .post('/api/account/register')
    .send({ username: unverifiedUid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)
  expect(r.body.data.verified).toBe(false)

  r = await requestUnverified
    .put('/api/account/profile')
    .send({ motto: 'test19025' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
  expect(r.body.code).toBe(ErrorCode.Forbidden)
})

it('verify account requires a CJLU SSO connection', async () => {
  const unverifiedUid = 'testverifyreq'
  const requestUnverified = supertest.agent(server)

  let r = await requestUnverified
    .post('/api/account/register')
    .send({ username: unverifiedUid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await requestUnverified
    .post('/api/account/verify')
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
  expect(r.body.code).toBe(ErrorCode.Forbidden)
})

it('verify account rejects a mismatched CJLU SSO provider id', async () => {
  const unverifiedUid = 'testverifymismatch'
  const requestUnverified = supertest.agent(server)

  let r = await requestUnverified
    .post('/api/account/register')
    .send({ username: unverifiedUid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  const user = await User.findOne({ uid: unverifiedUid })
  expect(user).toBeTruthy()
  await new OAuth({
    user: user!._id,
    provider: OAuthProvider.CJLU,
    providerId: 'test-cjlu-mismatch',
    displayName: 'tester',
    accessToken: 'test-token',
  }).save()

  r = await requestUnverified
    .post('/api/account/verify')
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
  expect(r.body.code).toBe(ErrorCode.Forbidden)
})

it('verify account via CJLU SSO unlocks gated fields', async () => {
  const unverifiedUid = 'testverified'
  const requestUnverified = supertest.agent(server)

  let r = await requestUnverified
    .post('/api/account/register')
    .send({ username: unverifiedUid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  const user = await User.findOne({ uid: unverifiedUid })
  expect(user).toBeTruthy()
  await new OAuth({
    user: user!._id,
    provider: OAuthProvider.CJLU,
    providerId: unverifiedUid,
    displayName: 'tester',
    accessToken: 'test-token',
  }).save()

  r = await requestUnverified
    .post('/api/account/verify')
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await requestUnverified
    .get('/api/account/profile')
  expect(r.status).toBe(200)
  expect(r.body.data.verified).toBe(true)

  r = await requestUnverified
    .put('/api/account/profile')
    .send({ motto: 'verified motto' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)
  expect(r.body.data.motto).toBe('verified motto')
})

it('user can unbind only their own OAuth connection', async () => {
  const userUid = 'testunbind'
  const otherUid = 'testunbindother'
  const requestUser = supertest.agent(server)

  let r = await requestUser
    .post('/api/account/register')
    .send({ username: userUid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await requestUser
    .post('/api/account/login')
    .send({ username: userUid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await supertest(server)
    .post('/api/account/register')
    .send({ username: otherUid, password: await encryptData(pwd) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  const user = await User.findOne({ uid: userUid })
  const otherUser = await User.findOne({ uid: otherUid })
  expect(user).toBeTruthy()
  expect(otherUser).toBeTruthy()

  await new OAuth({
    user: user!._id,
    provider: OAuthProvider.CJLU,
    providerId: userUid,
    displayName: 'tester',
    accessToken: 'test-token',
  }).save()
  await new OAuth({
    user: otherUser!._id,
    provider: OAuthProvider.CJLU,
    providerId: otherUid,
    displayName: 'other tester',
    accessToken: 'test-token',
  }).save()

  r = await requestUser.delete(`/api/oauth/${OAuthProvider.CJLU}`)
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  expect(await OAuth.countDocuments({ user: user!._id, provider: OAuthProvider.CJLU })).toBe(0)
  expect(await OAuth.countDocuments({ user: otherUser!._id, provider: OAuthProvider.CJLU })).toBe(1)
})

it('update user with school not valid (too long)', async () => {
  const r = await request
    .put('/api/account/profile')
    .send({ school: 'a'.repeat(31) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
})

it('update user\'s school then clear', async () => {
  let r = await request
    .put('/api/account/profile')
    .send({ school: 'test31975' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await request
    .get(`/api/users/${uid}`)
  expect(r.status).toBe(200)
  expect(r.body.data.school).toBe('test31975')

  r = await request
    .put('/api/account/profile')
    .send({ school: '' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await request
    .get(`/api/users/${uid}`)
  expect(r.status).toBe(200)
  expect(r.body.data.school).toBe('')
})

it('update user with mail not valid (too long)', async () => {
  const r = await request
    .put('/api/account/profile')
    .send({ mail: 'a'.repeat(255) })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
})

it('update user with mail not valid (invalid email)', async () => {
  const r = await request
    .put('/api/account/profile')
    .send({ mail: 'test' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(false)
})

it('update user\'s mail then clear', async () => {
  let r = await request
    .put('/api/account/profile')
    .send({ mail })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await request
    .get(`/api/users/${uid}`)
  expect(r.status).toBe(200)
  expect(r.body.data.mail).toBe(mail)

  r = await request
    .put('/api/account/profile')
    .send({ mail: '' })
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)

  r = await request
    .get(`/api/users/${uid}`)
  expect(r.status).toBe(200)
  expect(r.body.data.mail).toBe('')
})

it.skip('update user with privilege remains unchanged', async () => {
  const r = await request
    .put(`/api/users/${uid}`)
    .send({ privilege: UserPrivilege.User })
  expect(r.status).toBe(200)
})

it.skip('update user with privilege up to admin', async () => {
  const r = await request
    .put(`/api/users/${uid}`)
    .send({ privilege: UserPrivilege.Admin })
  expect(r.status).toBe(403)
})

it.skip('update user with privilege up to root', async () => {
  const r = await request
    .put(`/api/users/${uid}`)
    .send({ privilege: UserPrivilege.Root })
  expect(r.status).toBe(403)
})

it.skip('update user with new pwd not valid (too short)', async () => {
  const r = await request
    .put(`/api/users/${uid}`)
    .send({ oldPwd: pwd, newPwd: 'Aa@12' })
  expect(r.status).toBe(400)
})

it.skip('update user with new pwd not valid (too simple)', async () => {
  const r = await request
    .put(`/api/users/${uid}`)
    .send({ oldPwd: pwd, newPwd: '12345678' })
  expect(r.status).toBe(400)
})

it.skip('update user with wrong old pwd', async () => {
  const r = await request
    .put(`/api/users/${uid}`)
    .send({ oldPwd: `${pwd}7`, newPwd })
  expect(r.status).toBe(400)
})

it.skip('update user\'s pwd then check', async () => {
  let r = await request
    .put(`/api/users/${uid}`)
    .send({ oldPwd: pwd, newPwd })
  expect(r.status).toBe(200)

  r = await request
    .put(`/api/users/${uid}`)
  expect(r.status).toBe(401)

  r = await request
    .post('/api/account/login')
    .send({ username: uid, password: await encryptData(newPwd) })
  expect(r.status).toBe(200)

  r = await request
    .get('/api/account/profile')
  expect(r.status).toBe(200)
  expect(r.body.success).toBe(true)
  expect(r.body.data.uid).toBe(uid)
})

afterAll(() => {
  server.close()
})
