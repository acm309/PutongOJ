import type { Types } from '@putong-oj/db'
import { Buffer } from 'node:buffer'
import { Contest, Course, CourseMember, Problem, Solution, User } from '@putong-oj/db'
import { JudgeStatus } from '@putong-oj/shared'
import { configure, TextWriter, Uint8ArrayReader, ZipReader } from '@zip.js/zip.js'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'
import { userSeeds } from '../../seeds/user.ts'

configure({ useWebWorkers: false })

const server = app.listen()
const adminAgent = supertest.agent(server)
const userAgent = supertest.agent(server)

type Entry = { path: string, text: string, lastModDate: Date }

function binaryParser (res: NodeJS.ReadableStream, callback: (error: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = []
  res.on('data', (chunk: Buffer) => chunks.push(chunk))
  res.on('end', () => callback(null, Buffer.concat(chunks)))
}

async function readZip (body: Buffer): Promise<Entry[]> {
  const reader = new ZipReader(new Uint8ArrayReader(new Uint8Array(body)), { useWebWorkers: false })
  const entries = await reader.getEntries()
  const result: Entry[] = []
  for (const entry of entries) {
    if (!entry.getData) {
      continue
    }
    const text = await entry.getData(new TextWriter())
    result.push({ path: entry.filename, text, lastModDate: entry.lastModDate })
  }
  await reader.close()
  return result
}

const state = {
  contestId: 0,
  emptyContestId: 0,
  courseContestId: 0,
  problems: [] as Types.ObjectId[],
  createdAt: new Date('2026-01-02T03:04:05.000Z'),
}

beforeAll(async () => {
  const adminLogin = await adminAgent.post('/api/account/login').send({
    username: 'admin',
    password: await encryptData(deploy.adminInitPwd),
  })
  expect(adminLogin.body.success).toBe(true)

  const userLogin = await userAgent.post('/api/account/login').send({
    username: userSeeds.primaryuser.uid,
    password: await encryptData(userSeeds.primaryuser.pwd!),
  })
  expect(userLogin.body.success).toBe(true)

  const problems = await Problem.find({ pid: { $in: [ 1000, 1001 ] } }).select({ _id: 1 }).lean()
  expect(problems.length).toBe(2)
  state.problems = problems.map(problem => problem._id)

  const now = Date.now()
  const contest = await new Contest({
    title: 'Export Contest',
    startsAt: new Date(now - 3_600_000),
    endsAt: new Date(now + 3_600_000),
    problems: state.problems,
  }).save()
  state.contestId = contest.contestId

  const otherContest = await new Contest({
    title: 'Export Empty Contest',
    startsAt: new Date(now - 3_600_000),
    endsAt: new Date(now + 3_600_000),
    problems: state.problems,
  }).save()
  state.emptyContestId = otherContest.contestId

  const primary = await User.findOne({ uid: userSeeds.primaryuser.uid }).lean()
  if (!primary) {
    return expect.fail('Seed users missing')
  }

  await Solution.create([
    {
      contest: contest._id,
      problem: state.problems[0],
      user: primary._id,
      judge: JudgeStatus.Accepted,
      language: 2,
      length: 20,
      code: 'int main(){return 0;}',
      createdAt: state.createdAt,
      updatedAt: state.createdAt,
    },
    {
      contest: contest._id,
      problem: state.problems[1],
      user: primary._id,
      judge: JudgeStatus.WrongAnswer,
      language: 4,
      length: 24,
      code: 'print("hello, world")',
      createdAt: new Date(state.createdAt.getTime() + 60_000),
      updatedAt: new Date(state.createdAt.getTime() + 60_000),
    },
    {
      contest: contest._id,
      problem: state.problems[0],
      user: primary._id,
      judge: JudgeStatus.TimeLimitExceeded,
      language: 3,
      length: 30,
      code: 'public class Main { }',
      createdAt: new Date(state.createdAt.getTime() + 120_000),
      updatedAt: new Date(state.createdAt.getTime() + 120_000),
    },
  ])

  // A course contest where the plain user holds the manage-contest role.
  const course = await Course.findOne({ name: 'Java Basics' })
  if (!course) {
    return expect.fail('Seed course missing')
  }
  const courseContest = await new Contest({
    title: 'Export Course Contest',
    startsAt: new Date(now - 3_600_000),
    endsAt: new Date(now + 3_600_000),
    problems: state.problems,
    course: course._id,
  }).save()
  state.courseContestId = courseContest.contestId

  await CourseMember.findOneAndUpdate(
    { user: primary._id, course: course._id },
    { user: primary._id, course: course._id, role: { basic: true, manageContest: true } },
    { upsert: true, new: true },
  )
  await Solution.create({
    contest: courseContest._id,
    problem: state.problems[0],
    user: primary._id,
    judge: JudgeStatus.Accepted,
    language: 4,
    length: 18,
    code: 'print("course export")',
    createdAt: state.createdAt,
    updatedAt: state.createdAt,
  })
})

it('archives every solution as a zip grouped by problem', async () => {
  const res = await adminAgent
    .get(`/api/contests/${state.contestId}/solutions/archive`)
    .buffer(true)
    .parse(binaryParser)

  expect(res.status).toBe(200)
  expect(res.headers['content-type']).toBe('application/zip')
  expect(res.headers['content-disposition']).toMatch(/attachment; filename="contest-\d+-solutions-/)

  const entries = await readZip(res.body as Buffer)
  expect(entries.length).toBe(4)

  const csv = entries.find(entry => entry.path === 'solutions.csv')
  expect(csv).toBeTruthy()
  const lines = csv!.text.replace(/^\uFEFF/, '').trim().split('\r\n')
  expect(lines.length).toBe(4)
  expect(lines[0]).toBe('sid,uid,nick,pid,problem_title,language,judge,time_ms,memory_kb,code_length,created_at,path')
  expect(lines.some(line => line.includes(',1000,'))).toBe(true)
  expect(lines.some(line => line.endsWith('.cpp'))).toBe(true)
  expect(lines.some(line => line.endsWith('.py'))).toBe(true)
  expect(lines.some(line => line.endsWith('.java'))).toBe(true)

  const codeEntries = entries.filter(entry => entry.path !== 'solutions.csv')
  expect(codeEntries.length).toBe(3)
  for (const entry of codeEntries) {
    expect(entry.path).toMatch(/^\d+-[^/]+\/\d+-[^/]+\.(cpp|py|java)$/)
    expect(entry.text.length > 0).toBe(true)
    expect(entry.lastModDate instanceof Date).toBe(true)
    expect(Math.abs(entry.lastModDate.getTime() - state.createdAt.getTime()) <= 3_600_000).toBe(true)
  }

  const cpp = codeEntries.find(entry => entry.text === 'int main(){return 0;}')
  expect(cpp).toBeTruthy()
  expect(cpp!.path.endsWith(`-${userSeeds.primaryuser.uid}.cpp`)).toBe(true)
})

it('timestamp on each entry matches the submission time', async () => {
  const res = await adminAgent
    .get(`/api/contests/${state.contestId}/solutions/archive`)
    .buffer(true)
    .parse(binaryParser)
  const entries = await readZip(res.body as Buffer)
  const first = entries.find(entry => entry.text === 'int main(){return 0;}')
  expect(first).toBeTruthy()
  expect(Math.abs(first!.lastModDate.getTime() - state.createdAt.getTime()) <= 2_000).toBe(true)
})

it('archives grouped by user when asked', async () => {
  const res = await adminAgent
    .get(`/api/contests/${state.contestId}/solutions/archive`)
    .query({ groupBy: 'user' })
    .buffer(true)
    .parse(binaryParser)

  const entries = await readZip(res.body as Buffer)
  const codeEntries = entries.filter(entry => entry.path !== 'solutions.csv')
  expect(codeEntries.length).toBe(3)
  for (const entry of codeEntries) {
    expect(entry.path).toMatch(/^[^/]+\/100[01]-\d+\.(cpp|py|java)$/)
  }
})

it('course contest manager without admin privilege can archive', async () => {
  const res = await userAgent
    .get(`/api/contests/${state.courseContestId}/solutions/archive`)
    .buffer(true)
    .parse(binaryParser)

  expect(res.status).toBe(200)
  expect(res.headers['content-type']).toBe('application/zip')
  const entries = await readZip(res.body as Buffer)
  expect(entries.length).toBe(2)
  const csv = entries.find(entry => entry.path === 'solutions.csv')
  expect(csv).toBeTruthy()
  expect(csv!.text.includes(userSeeds.primaryuser.uid)).toBe(true)
  expect(csv!.text.includes('accepted')).toBe(true)
  const code = entries.find(entry => entry.path !== 'solutions.csv')
  expect(code).toBeTruthy()
  expect(code!.text).toBe('print("course export")')
})

it('plain participant cannot archive solutions', async () => {
  const res = await userAgent.get(`/api/contests/${state.contestId}/solutions/archive`)

  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('rejects unknown grouping values', async () => {
  const res = await adminAgent
    .get(`/api/contests/${state.contestId}/solutions/archive`)
    .query({ groupBy: 'month' })

  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('reports an empty contest instead of an empty archive', async () => {
  const res = await adminAgent.get(`/api/contests/${state.emptyContestId}/solutions/archive`)

  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

it('unknown contest is a 404', async () => {
  const res = await adminAgent.get('/api/contests/99999999/solutions/archive')

  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(404)
})

afterAll(() => {
  server.close()
})
