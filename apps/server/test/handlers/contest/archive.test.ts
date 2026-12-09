import type { Types } from '@putong-oj/db'
import { Buffer } from 'node:buffer'
import { Contest, Course, CourseMember, Problem, Solution, User } from '@putong-oj/db'
import { JudgeStatus } from '@putong-oj/shared'
import { configure, TextWriter, Uint8ArrayReader, ZipReader } from '@zip.js/zip.js'
import test from 'ava'
import supertest from 'supertest'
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

test.before('Seed contests and solutions for archiving tests', async (t) => {
  const adminLogin = await adminAgent.post('/api/account/login').send({
    username: 'admin',
    password: await encryptData(deploy.adminInitPwd),
  })
  t.true(adminLogin.body.success)

  const userLogin = await userAgent.post('/api/account/login').send({
    username: userSeeds.primaryuser.uid,
    password: await encryptData(userSeeds.primaryuser.pwd!),
  })
  t.true(userLogin.body.success)

  const problems = await Problem.find({ pid: { $in: [ 1000, 1001 ] } }).select({ _id: 1 }).lean()
  t.is(problems.length, 2)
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
    return t.fail('Seed users missing')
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
    return t.fail('Seed course missing')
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

test.serial('Archives every solution as a zip grouped by problem', async (t) => {
  const res = await adminAgent
    .get(`/api/contests/${state.contestId}/solutions/archive`)
    .buffer(true)
    .parse(binaryParser)

  t.is(res.status, 200)
  t.is(res.headers['content-type'], 'application/zip')
  t.regex(res.headers['content-disposition'], /attachment; filename="contest-\d+-solutions-/)

  const entries = await readZip(res.body as Buffer)
  t.is(entries.length, 4)

  const csv = entries.find(entry => entry.path === 'solutions.csv')
  t.truthy(csv)
  const lines = csv!.text.replace(/^\uFEFF/, '').trim().split('\r\n')
  t.is(lines.length, 4)
  t.is(lines[0], 'sid,uid,nick,pid,problem_title,language,judge,time_ms,memory_kb,code_length,created_at,path')
  t.true(lines.some(line => line.includes(',1000,')))
  t.true(lines.some(line => line.endsWith('.cpp')))
  t.true(lines.some(line => line.endsWith('.py')))
  t.true(lines.some(line => line.endsWith('.java')))

  const codeEntries = entries.filter(entry => entry.path !== 'solutions.csv')
  t.is(codeEntries.length, 3)
  for (const entry of codeEntries) {
    t.regex(entry.path, /^\d+-[^/]+\/\d+-[^/]+\.(cpp|py|java)$/)
    t.true(entry.text.length > 0)
    t.true(entry.lastModDate instanceof Date)
    t.true(Math.abs(entry.lastModDate.getTime() - state.createdAt.getTime()) <= 3_600_000)
  }

  const cpp = codeEntries.find(entry => entry.text === 'int main(){return 0;}')
  t.truthy(cpp)
  t.true(cpp!.path.endsWith(`-${userSeeds.primaryuser.uid}.cpp`))
})

test.serial('Timestamp on each entry matches the submission time', async (t) => {
  const res = await adminAgent
    .get(`/api/contests/${state.contestId}/solutions/archive`)
    .buffer(true)
    .parse(binaryParser)
  const entries = await readZip(res.body as Buffer)
  const first = entries.find(entry => entry.text === 'int main(){return 0;}')
  t.truthy(first)
  t.true(Math.abs(first!.lastModDate.getTime() - state.createdAt.getTime()) <= 2_000)
})

test.serial('Archives grouped by user when asked', async (t) => {
  const res = await adminAgent
    .get(`/api/contests/${state.contestId}/solutions/archive`)
    .query({ groupBy: 'user' })
    .buffer(true)
    .parse(binaryParser)

  const entries = await readZip(res.body as Buffer)
  const codeEntries = entries.filter(entry => entry.path !== 'solutions.csv')
  t.is(codeEntries.length, 3)
  for (const entry of codeEntries) {
    t.regex(entry.path, /^[^/]+\/100[01]-\d+\.(cpp|py|java)$/)
  }
})

test.serial('Course contest manager without admin privilege can archive', async (t) => {
  const res = await userAgent
    .get(`/api/contests/${state.courseContestId}/solutions/archive`)
    .buffer(true)
    .parse(binaryParser)

  t.is(res.status, 200)
  t.is(res.headers['content-type'], 'application/zip')
  const entries = await readZip(res.body as Buffer)
  t.is(entries.length, 2)
  const csv = entries.find(entry => entry.path === 'solutions.csv')
  t.truthy(csv)
  t.true(csv!.text.includes(userSeeds.primaryuser.uid))
  t.true(csv!.text.includes('accepted'))
  const code = entries.find(entry => entry.path !== 'solutions.csv')
  t.truthy(code)
  t.is(code!.text, 'print("course export")')
})

test.serial('Plain participant cannot archive solutions', async (t) => {
  const res = await userAgent.get(`/api/contests/${state.contestId}/solutions/archive`)

  t.false(res.body.success)
  t.is(res.body.code, 404)
})

test.serial('Rejects unknown grouping values', async (t) => {
  const res = await adminAgent
    .get(`/api/contests/${state.contestId}/solutions/archive`)
    .query({ groupBy: 'month' })

  t.false(res.body.success)
  t.is(res.body.code, 400)
})

test.serial('Reports an empty contest instead of an empty archive', async (t) => {
  const res = await adminAgent.get(`/api/contests/${state.emptyContestId}/solutions/archive`)

  t.false(res.body.success)
  t.is(res.body.code, 404)
})

test.serial('Unknown contest is a 404', async (t) => {
  const res = await adminAgent.get('/api/contests/99999999/solutions/archive')

  t.false(res.body.success)
  t.is(res.body.code, 404)
})

test.after.always('Close server', () => {
  server.close()
})
