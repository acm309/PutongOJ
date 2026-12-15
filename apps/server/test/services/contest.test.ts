import { Contest, Problem, Solution, User } from '@putong-oj/db'
import { CacheKey, cacheService } from '@putong-oj/infra'
import { JudgeStatus, ParticipationStatus } from '@putong-oj/shared'
import { expect, it } from 'vitest'
import { contestService } from '../../src/services/contest.ts'
import { userSeeds } from '../seeds/user.ts'
import '../../src/config/db.ts'
import '../../src/config/redis.ts'

// ─── shared state ────────────────────────────────────────────────────────────

const ctx = {
  contestId: undefined as number | undefined,
  contestObjectId: undefined as any | undefined,
  userObjectId: undefined as any | undefined,
}

const now = Date.now()
const testContest = {
  title: 'Service Test Contest',
  startsAt: new Date(now - 60_000),
  endsAt: new Date(now + 60 * 60_000),
  isHidden: false,
  isPublic: true,
  course: null,
}

// ─── createContest ───────────────────────────────────────────────────────────

it('createContest: creates a contest and returns it', async () => {
  const contest = await contestService.createContest(testContest)

  expect(contest).toBeTruthy()
  expect(typeof contest.contestId).toBe('number')
  expect(contest.contestId > 0).toBe(true)
  expect(contest.title).toBe(testContest.title)
  expect(contest.isPublic).toBe(testContest.isPublic)
  expect(contest.isHidden).toBe(testContest.isHidden)

  ctx.contestId = contest.contestId
  ctx.contestObjectId = contest._id
})

it('createContest: endsAt before startsAt throws', async () => {
  await expect(() => contestService.createContest({
    ...testContest,
    title: 'Invalid Time Contest',
    startsAt: new Date(now + 60_000),
    endsAt: new Date(now),
  })).rejects.toThrow()
})

// ─── getContest ──────────────────────────────────────────────────────────────

it('getContest: returns the contest by contestId', async () => {
  const contestId = ctx.contestId
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const contest = await contestService.getContest(contestId)

  expect(contest).toBeTruthy()
  expect(contest?.contestId).toBe(contestId)
  expect(contest?.title).toBe(testContest.title)
})

it('getContest: returns null for non-existent contestId', async () => {
  const contest = await contestService.getContest(0)
  expect(contest).toBe(null)
})

// ─── findContests ────────────────────────────────────────────────────────────

it('findContests: returns paginated results', async () => {
  const result = await contestService.findContests(
    { page: 1, pageSize: 10, sort: -1, sortBy: 'createdAt' },
    {},
  )

  expect(result).toBeTruthy()
  expect(result.total >= 1).toBe(true)
  expect(Array.isArray(result.docs)).toBe(true)
  expect(result.docs.some(c => c.contestId === ctx.contestId)).toBe(true)
})

it('findContests: title filter narrows results', async () => {
  const result = await contestService.findContests(
    { page: 1, pageSize: 10, sort: -1, sortBy: 'createdAt' },
    { title: 'Service Test' },
  )

  expect(result).toBeTruthy()
  expect(result.docs.every(c => c.title.includes('Service Test'))).toBe(true)
})

it('findContests: title filter that matches nothing returns empty docs', async () => {
  const result = await contestService.findContests(
    { page: 1, pageSize: 10, sort: -1, sortBy: 'createdAt' },
    { title: 'THIS_SHOULD_NEVER_MATCH_XYZ_999' },
  )

  expect(result.total).toBe(0)
  expect(result.docs.length).toBe(0)
})

it('findContests: applies the explicit hidden-contest filter', async () => {
  // Create a hidden public contest
  const hidden = await contestService.createContest({
    ...testContest,
    title: 'Hidden Service Contest',
    isHidden: true,
  })

  const visibleResult = await contestService.findContests(
    { page: 1, pageSize: 50, sort: -1, sortBy: 'createdAt' },
    { isHidden: { $ne: true } },
  )

  expect(visibleResult.docs.some(c => c.contestId === hidden.contestId)).toBe(false)

  const allResult = await contestService.findContests(
    { page: 1, pageSize: 50, sort: -1, sortBy: 'createdAt' },
    {},
  )

  expect(allResult.docs.some(c => c.contestId === hidden.contestId)).toBe(true)

  // Clean up
  await Contest.deleteOne({ contestId: hidden.contestId })
})

// ─── getProblemsWithStats ────────────────────────────────────────────────────

it('getProblemsWithStats: counts distinct submitters and solvers', async () => {
  const problem = await Problem.findOne({ pid: 1000 }).lean()
  if (!problem) { return expect.fail('Problem 1000 not in DB') }

  const contest = await contestService.createContest({
    ...testContest,
    title: 'Stats Test Contest',
  })
  await contestService.updateContest(contest.contestId, { problems: [ problem._id ] })

  const primary = await User.findOne({ uid: userSeeds.primaryuser.uid }).lean()
  const accepter = await User.findOne({ uid: userSeeds.ugordon.uid }).lean()
  const failer = await User.findOne({ uid: userSeeds.kevin63.uid }).lean()
  if (!primary || !accepter || !failer) { return expect.fail('Seed users missing') }

  const makeSolution = (user: { _id: any }, judge: JudgeStatus) => ({
    contest: contest._id,
    problem: problem._id,
    user: user._id,
    judge,
    language: 2,
    length: 12,
    code: 'int main(){}',
  })

  await Solution.create([
    makeSolution(primary, JudgeStatus.Accepted),
    makeSolution(accepter, JudgeStatus.Accepted),
    makeSolution(failer, JudgeStatus.WrongAnswer),
  ])

  const stats = await contestService.getProblemsWithStats(contest._id, false)
  expect(stats.length).toBe(1)
  expect(stats[0].problemId).toBe(1000)
  expect(stats[0].index).toBe(1)
  // submit counts distinct submitters, solve counts distinct users with an Accepted solution
  expect(stats[0].submit).toBe(3)
  expect(stats[0].solve).toBe(2)

  await Solution.deleteMany({ contest: contest._id })
  await cacheService.remove(CacheKey.contestProblems(contest._id, false))
  await Contest.deleteOne({ contestId: contest.contestId })
})

// ─── updateContest ───────────────────────────────────────────────────────────

it('updateContest: updates title and returns true', async () => {
  const contestId = ctx.contestId
  if (!contestId) { return expect.fail('No contestId from prior test') }

  const updated = await contestService.updateContest(contestId, { title: 'Updated Title' })
  expect(updated).toBe(true)

  const contest = await contestService.getContest(contestId)
  expect(contest?.title).toBe('Updated Title')
})

it('updateContest: returns false for non-existent contestId', async () => {
  const updated = await contestService.updateContest(0, { title: 'Ghost' })
  expect(updated).toBe(false)
})

// ─── getParticipation / updateParticipation ───────────────────────────────────

it('getParticipation: returns NotApplied when no record exists', async () => {
  // Find a user from seeds
  const user = await User.findOne({ uid: userSeeds.primaryuser.uid }).lean()
  if (!user) { return expect.fail('primaryuser not in DB') }
  ctx.userObjectId = user._id

  const contestObjectId = ctx.contestObjectId
  if (!contestObjectId) { return expect.fail('No contestObjectId from prior test') }

  const status = await contestService.getParticipation(user._id, contestObjectId)
  expect(status).toBe(ParticipationStatus.NotApplied)
})

it('updateParticipation: upserts and getParticipation reflects new status', async () => {
  const userId = ctx.userObjectId
  const contestObjectId = ctx.contestObjectId
  if (!userId || !contestObjectId) { return expect.fail('Missing user/contest ObjectId') }

  await contestService.updateParticipation(userId, contestObjectId, ParticipationStatus.Approved)

  const status = await contestService.getParticipation(userId, contestObjectId)
  expect(status).toBe(ParticipationStatus.Approved)
})

it('updateParticipation: can update status again (idempotent upsert)', async () => {
  const userId = ctx.userObjectId
  const contestObjectId = ctx.contestObjectId
  if (!userId || !contestObjectId) { return expect.fail('Missing user/contest ObjectId') }

  await contestService.updateParticipation(userId, contestObjectId, ParticipationStatus.NotApplied)

  const status = await contestService.getParticipation(userId, contestObjectId)
  expect(status).toBe(ParticipationStatus.NotApplied)
})

it('findParticipants: returns approved participant records', async () => {
  const userId = ctx.userObjectId
  const contestObjectId = ctx.contestObjectId
  if (!userId || !contestObjectId) { return expect.fail('Missing user/contest ObjectId') }

  await contestService.updateParticipation(userId, contestObjectId, ParticipationStatus.Approved)

  const result = await contestService.findParticipants(
    contestObjectId,
    { page: 1, pageSize: 10, sort: -1, sortBy: 'updatedAt' },
    { status: ParticipationStatus.Approved },
  )

  expect(result.total >= 1).toBe(true)
  expect(result.docs.some(doc => doc.username === userSeeds.primaryuser.uid)).toBe(true)
})

it('findParticipants: user filter narrows results', async () => {
  const contestObjectId = ctx.contestObjectId
  if (!contestObjectId) { return expect.fail('Missing contest ObjectId') }

  const result = await contestService.findParticipants(
    contestObjectId,
    { page: 1, pageSize: 10, sort: -1, sortBy: 'updatedAt' },
    { user: 'primary', status: ParticipationStatus.Approved },
  )

  expect(result.docs.every(doc => doc.username.includes('primary') || doc.nickname.includes('primary'))).toBe(true)
})

it('updateParticipantStatus: updates existing record only', async () => {
  const userId = ctx.userObjectId
  const contestObjectId = ctx.contestObjectId
  if (!userId || !contestObjectId) { return expect.fail('Missing user/contest ObjectId') }

  const updated = await contestService.updateParticipantStatus(
    userId,
    contestObjectId,
    ParticipationStatus.Suspended,
  )

  expect(updated).toBe(true)
  expect(await contestService.getParticipation(userId, contestObjectId)).toBe(ParticipationStatus.Suspended)
})
