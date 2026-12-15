import { ParticipationStatus } from '@putong-oj/shared'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const adminAgent = supertest.agent(server)
const userAgent = supertest.agent(server)
const user = userSeeds.primaryuser as { uid: string, pwd: string }

// ─── shared state ─────────────────────────────────────────────────────────────

const state = {
  publicContestId: undefined as number | undefined,
  passwordContestId: undefined as number | undefined,
  ipBlockedContestId: undefined as number | undefined,
  futureContestId: undefined as number | undefined,
  endedContestId: undefined as number | undefined,
  earlyExitContestId: undefined as number | undefined,
  endedContestWithEarlyExitId: undefined as number | undefined,
  allowedUserContestId: undefined as number | undefined,
  allowedGroupContestId: undefined as number | undefined,
  disallowedGroupContestId: undefined as number | undefined,
}

const now = Date.now()
const makeContest = (overrides: object) => ({
  title: 'User Test Contest',
  startsAt: new Date(now - 60_000).toISOString(),
  endsAt: new Date(now + 5 * 60 * 60_000).toISOString(),
  isHidden: false,
  isPublic: false,
  ...overrides,
})

beforeAll(async () => {
  // Login as admin
  const adminLogin = await adminAgent
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })
  expect(adminLogin.status).toBe(200)
  expect(adminLogin.body.success).toBe(true)

  // Create a public contest
  const pub = await adminAgent
    .post('/api/contests')
    .send(makeContest({ title: 'User Public Contest', isPublic: true }))
  expect(pub.body.success, `Create public contest failed: ${pub.body.message}`).toBe(true)
  state.publicContestId = pub.body.data.contestId

  // Create a password-protected contest
  const passwordContestRes = await adminAgent
    .post('/api/contests')
    .send(makeContest({ title: 'User Password Contest' }))
  expect(passwordContestRes.body.success).toBe(true)
  state.passwordContestId = passwordContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.passwordContestId}/configs`)
    .send({ password: 'secret123' })

  // Create a contest with IP whitelist enabled and an empty whitelist (blocks everyone)
  const ipContestRes = await adminAgent
    .post('/api/contests')
    .send(makeContest({ title: 'User IP Blocked Contest', isPublic: true }))
  expect(ipContestRes.body.success).toBe(true)
  state.ipBlockedContestId = ipContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.ipBlockedContestId}/configs`)
    .send({ ipWhitelistEnabled: true, ipWhitelist: [] })

  const futureContestRes = await adminAgent
    .post('/api/contests')
    .send({
      ...makeContest({ title: 'User Future Contest', isPublic: true }),
      startsAt: new Date(now + 60 * 60_000).toISOString(),
      endsAt: new Date(now + 3 * 60 * 60_000).toISOString(),
    })
  expect(futureContestRes.body.success).toBe(true)
  state.futureContestId = futureContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.futureContestId}/configs`)
    .send({ problems: [ 1000 ] })

  const endedContestRes = await adminAgent
    .post('/api/contests')
    .send({
      ...makeContest({ title: 'User Ended Contest', isPublic: true }),
      startsAt: new Date(now - 3 * 60 * 60_000).toISOString(),
      endsAt: new Date(now - 60 * 60_000).toISOString(),
    })
  expect(endedContestRes.body.success).toBe(true)
  state.endedContestId = endedContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.endedContestId}/configs`)
    .send({ problems: [ 1000 ] })

  // Create a contest with early exit enabled
  const earlyExitContestRes = await adminAgent
    .post('/api/contests')
    .send(makeContest({ title: 'User Early Exit Contest', isPublic: true }))
  expect(earlyExitContestRes.body.success).toBe(true)
  state.earlyExitContestId = earlyExitContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.earlyExitContestId}/configs`)
    .send({ allowEarlyExit: true, problems: [ 1000 ] })

  // Create an ended contest with early exit enabled
  const endedEarlyExitContestRes = await adminAgent
    .post('/api/contests')
    .send({
      ...makeContest({ title: 'User Ended Early Exit Contest', isPublic: true }),
      startsAt: new Date(now - 3 * 60 * 60_000).toISOString(),
      endsAt: new Date(now - 60 * 60_000).toISOString(),
    })
  expect(endedEarlyExitContestRes.body.success).toBe(true)
  state.endedContestWithEarlyExitId = endedEarlyExitContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.endedContestWithEarlyExitId}/configs`)
    .send({ allowEarlyExit: true, problems: [ 1000 ] })

  // Create a private contest that allow-lists primaryuser (no password)
  const allowedUserContestRes = await adminAgent
    .post('/api/contests')
    .send(makeContest({ title: 'User Allow-listed Contest', isPublic: false }))
  expect(allowedUserContestRes.body.success).toBe(true)
  state.allowedUserContestId = allowedUserContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.allowedUserContestId}/configs`)
    .send({ allowedUsers: [ user.uid ], problems: [ 1000 ] })

  // Create a private contest restricted to a group primaryuser belongs to
  const allowGroupRes = await adminAgent
    .post('/api/admin/groups')
    .send({ name: 'User Allow Group' })
  expect(allowGroupRes.body.success).toBe(true)
  const allowGroupId: string = allowGroupRes.body.data.id
  await adminAgent
    .put(`/api/admin/groups/${allowGroupId}/members`)
    .send({ members: [ user.uid ] })

  const allowedGroupContestRes = await adminAgent
    .post('/api/contests')
    .send(makeContest({ title: 'User Allowed Group Contest', isPublic: false }))
  expect(allowedGroupContestRes.body.success).toBe(true)
  state.allowedGroupContestId = allowedGroupContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.allowedGroupContestId}/configs`)
    .send({ allowedGroups: [ allowGroupId ], problems: [ 1000 ] })

  // Create a private contest restricted to a group primaryuser does NOT belong to
  const denyGroupRes = await adminAgent
    .post('/api/admin/groups')
    .send({ name: 'User Deny Group' })
  expect(denyGroupRes.body.success).toBe(true)
  const denyGroupId: string = denyGroupRes.body.data.id

  const disallowedGroupContestRes = await adminAgent
    .post('/api/contests')
    .send(makeContest({ title: 'User Disallowed Group Contest', isPublic: false }))
  expect(disallowedGroupContestRes.body.success).toBe(true)
  state.disallowedGroupContestId = disallowedGroupContestRes.body.data.contestId
  await adminAgent
    .put(`/api/contests/${state.disallowedGroupContestId}/configs`)
    .send({ allowedGroups: [ denyGroupId ], problems: [ 1000 ] })

  // Login as primaryuser
  const userLogin = await userAgent
    .post('/api/account/login')
    .send({
      username: user.uid,
      password: await encryptData(user.pwd),
    })
  expect(userLogin.status).toBe(200)
  expect(userLogin.body.success).toBe(true)
})

// ─── Cannot create contest as normal user ─────────────────────────────────────

it('user cannot create a contest (forbidden)', async () => {
  const res = await userAgent
    .post('/api/contests')
    .send(makeContest({ title: 'User Created Contest' }))

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

// ─── GET /api/contests/:contestId/participation ──────────────────────────────

it('participation status: NotApplied before joining', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent.get(`/api/contests/${state.publicContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.participation).toBe(ParticipationStatus.NotApplied)
  expect(res.body.data.canParticipate).toBe(true)
  expect(res.body.data.isJury).toBe(false)
  expect(res.body.data.isIpBlocked).toBe(false)
  expect(res.body.data.hasStarted).toBe(true)
})

it('participation status: future contest reports hasStarted=false', async () => {
  if (!state.futureContestId) { return expect.fail('No futureContestId') }

  const res = await userAgent.get(`/api/contests/${state.futureContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.participation).toBe(ParticipationStatus.NotApplied)
  expect(res.body.data.canParticipate).toBe(true)
  expect(res.body.data.hasStarted).toBe(false)
})

// ─── POST /api/contests/:contestId/participation ─────────────────────────────

it('participate in public contest: succeeds', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.publicContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('participate in public contest: already participated returns error', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.publicContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('participate in future contest before start: succeeds', async () => {
  if (!state.futureContestId) { return expect.fail('No futureContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.futureContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('future contest detail remains inaccessible before start', async () => {
  if (!state.futureContestId) { return expect.fail('No futureContestId') }

  const res = await userAgent.get(`/api/contests/${state.futureContestId}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('future contest ranklist remains inaccessible before start', async () => {
  if (!state.futureContestId) { return expect.fail('No futureContestId') }

  const res = await userAgent.get(`/api/contests/${state.futureContestId}/ranklist`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('future contest discussions remain inaccessible before start', async () => {
  if (!state.futureContestId) { return expect.fail('No futureContestId') }

  const res = await userAgent.get(`/api/contests/${state.futureContestId}/discussions`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('participate in ended contest after finish: succeeds', async () => {
  if (!state.endedContestId) { return expect.fail('No endedContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.endedContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('ended contest detail is accessible after joining', async () => {
  if (!state.endedContestId) { return expect.fail('No endedContestId') }

  const res = await userAgent.get(`/api/contests/${state.endedContestId}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.contestId).toBe(state.endedContestId)
})

it('ended contest ranklist is accessible after joining', async () => {
  if (!state.endedContestId) { return expect.fail('No endedContestId') }

  const res = await userAgent.get(`/api/contests/${state.endedContestId}/ranklist`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

// ─── GET /api/contests/:contestId after participation ────────────────────────

it('get public contest detail after participation: accessible', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent.get(`/api/contests/${state.publicContestId}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.contestId).toBe(state.publicContestId)
  expect(res.body.data.isJury).toBe(false)
  expect(Array.isArray(res.body.data.problems)).toBe(true)
})

it('get contest detail without participation: access denied', async () => {
  if (!state.passwordContestId) { return expect.fail('No passwordContestId') }

  const res = await userAgent.get(`/api/contests/${state.passwordContestId}`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

// ─── POST /api/contests/:contestId/participation (password contest) ──────────

it('participation status: password contest shows canParticipateByPassword', async () => {
  if (!state.passwordContestId) { return expect.fail('No passwordContestId') }

  const res = await userAgent.get(`/api/contests/${state.passwordContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.participation).toBe(ParticipationStatus.NotApplied)
  expect(res.body.data.canParticipate).toBe(false)
  expect(res.body.data.canParticipateByPassword).toBe(true)
})

it('participate with wrong password: forbidden', async () => {
  if (!state.passwordContestId) { return expect.fail('No passwordContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.passwordContestId}/participation`)
    .send({ password: 'wrongpassword' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('participate with correct password: succeeds', async () => {
  if (!state.passwordContestId) { return expect.fail('No passwordContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.passwordContestId}/participation`)
    .send({ password: 'secret123' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

// ─── Allow-listed private contest (no password) ──────────────────────────────

it('participation status: allow-listed user can participate without password', async () => {
  if (!state.allowedUserContestId) { return expect.fail('No allowedUserContestId') }

  const res = await userAgent.get(`/api/contests/${state.allowedUserContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.participation).toBe(ParticipationStatus.NotApplied)
  expect(res.body.data.canParticipate).toBe(true)
  expect(res.body.data.canParticipateByPassword).toBe(false)
})

it('participate in allow-listed private contest without password: succeeds', async () => {
  if (!state.allowedUserContestId) { return expect.fail('No allowedUserContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.allowedUserContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

// ─── Group-restricted private contests (no password) ─────────────────────────

it('participation status: group member can participate without password', async () => {
  if (!state.allowedGroupContestId) { return expect.fail('No allowedGroupContestId') }

  const res = await userAgent.get(`/api/contests/${state.allowedGroupContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.participation).toBe(ParticipationStatus.NotApplied)
  expect(res.body.data.canParticipate).toBe(true)
  expect(res.body.data.canParticipateByPassword).toBe(false)
})

it('participate in group-restricted contest as a member without password: succeeds', async () => {
  if (!state.allowedGroupContestId) { return expect.fail('No allowedGroupContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.allowedGroupContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('participation status: non-member cannot participate in group-restricted contest', async () => {
  if (!state.disallowedGroupContestId) { return expect.fail('No disallowedGroupContestId') }

  const res = await userAgent.get(`/api/contests/${state.disallowedGroupContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.participation).toBe(ParticipationStatus.NotApplied)
  expect(res.body.data.canParticipate).toBe(false)
  expect(res.body.data.canParticipateByPassword).toBe(false)
})

it('participate in group-restricted contest without membership: forbidden', async () => {
  if (!state.disallowedGroupContestId) { return expect.fail('No disallowedGroupContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.disallowedGroupContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

// ─── IP whitelist blocking ────────────────────────────────────────────────────

it('participation status: IP-blocked contest shows isIpBlocked=true', async () => {
  if (!state.ipBlockedContestId) { return expect.fail('No ipBlockedContestId') }

  const res = await userAgent.get(`/api/contests/${state.ipBlockedContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.isIpBlocked).toBe(true)
  expect(res.body.data.canParticipate).toBe(false)
})

it('participate in IP-blocked contest: returns 403', async () => {
  if (!state.ipBlockedContestId) { return expect.fail('No ipBlockedContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.ipBlockedContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

// ─── Config endpoint: non-jury cannot access ─────────────────────────────────

it('get contest config as non-jury returns 404', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent.get(`/api/contests/${state.publicContestId}/configs`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('update contest config as non-jury returns 404', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent
    .put(`/api/contests/${state.publicContestId}/configs`)
    .send({ title: 'Hacked Title' })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('list participants as non-jury returns 404', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent.get(`/api/contests/${state.publicContestId}/participants`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('update participant status as non-jury returns 404', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent
    .put(`/api/contests/${state.publicContestId}/participants/${user.uid}`)
    .send({ status: ParticipationStatus.Suspended })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

// ─── Participation status: Approved after joining ────────────────────────────

it('participation status: Approved after joining public contest', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent.get(`/api/contests/${state.publicContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.participation).toBe(ParticipationStatus.Approved)
})

it('suspended user cannot access contest detail or ranklist', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const suspendRes = await adminAgent
    .put(`/api/contests/${state.publicContestId}/participants/${user.uid}`)
    .send({ status: ParticipationStatus.Suspended })
  expect(suspendRes.body.success).toBe(true)

  const detailRes = await userAgent.get(`/api/contests/${state.publicContestId}`)
  expect(detailRes.body.success).toBe(false)
  expect(detailRes.body.code).toBe(404)

  const ranklistRes = await userAgent.get(`/api/contests/${state.publicContestId}/ranklist`)
  expect(ranklistRes.body.success).toBe(false)
  expect(ranklistRes.body.code).toBe(404)
})

it('restored user can access contest detail again', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const restoreRes = await adminAgent
    .put(`/api/contests/${state.publicContestId}/participants/${user.uid}`)
    .send({ status: ParticipationStatus.Approved })
  expect(restoreRes.body.success).toBe(true)

  const detailRes = await userAgent.get(`/api/contests/${state.publicContestId}`)
  expect(detailRes.body.success).toBe(true)
  expect(detailRes.body.data.contestId).toBe(state.publicContestId)
})

// ─── Early exit functionality ─────────────────────────────────────────────────────

it('participate in early exit contest: succeeds', async () => {
  if (!state.earlyExitContestId) { return expect.fail('No earlyExitContestId') }

  const res = await userAgent
    .post(`/api/contests/${state.earlyExitContestId}/participation`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('early exit: succeeds when contest allows and user is Approved', async () => {
  if (!state.earlyExitContestId) { return expect.fail('No earlyExitContestId') }

  const res = await userAgent
    .put(`/api/contests/${state.earlyExitContestId}/participation/early-exit`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
})

it('early exit: participation status becomes EarlyExit after early exit', async () => {
  if (!state.earlyExitContestId) { return expect.fail('No earlyExitContestId') }

  const res = await userAgent.get(`/api/contests/${state.earlyExitContestId}/participation`)

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  expect(res.body.data.participation).toBe(ParticipationStatus.EarlyExit)
})

it('early exit: user cannot access contest during contest after early exit', async () => {
  if (!state.earlyExitContestId) { return expect.fail('No earlyExitContestId') }

  const detailRes = await userAgent.get(`/api/contests/${state.earlyExitContestId}`)
  expect(detailRes.body.success).toBe(false)
  expect(detailRes.body.code).toBe(404)

  const ranklistRes = await userAgent.get(`/api/contests/${state.earlyExitContestId}/ranklist`)
  expect(ranklistRes.body.success).toBe(false)
  expect(ranklistRes.body.code).toBe(404)
})

it('early exit: cannot early exit again when status is already EarlyExit', async () => {
  if (!state.earlyExitContestId) { return expect.fail('No earlyExitContestId') }

  const res = await userAgent
    .put(`/api/contests/${state.earlyExitContestId}/participation/early-exit`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('early exit: cannot early exit in contest that does not allow it', async () => {
  if (!state.publicContestId) { return expect.fail('No publicContestId') }

  const res = await userAgent
    .put(`/api/contests/${state.publicContestId}/participation/early-exit`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('early exit: cannot early exit in ended contest', async () => {
  if (!state.endedContestWithEarlyExitId) { return expect.fail('No endedContestWithEarlyExitId') }

  // Participate in ended contest first
  const participateRes = await userAgent
    .post(`/api/contests/${state.endedContestWithEarlyExitId}/participation`)
    .send({})
  expect(participateRes.body.success).toBe(true)

  // Try to early exit in ended contest
  const res = await userAgent
    .put(`/api/contests/${state.endedContestWithEarlyExitId}/participation/early-exit`)
    .send({})

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  // Returns 403 because contest has ended
  expect(res.body.code).toBe(403)
})

afterAll(() => {
  server.close()
})
