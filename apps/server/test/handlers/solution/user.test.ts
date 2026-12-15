import { Contest, Problem, Solution, User } from '@putong-oj/db'
import { Language } from '@putong-oj/shared'
import supertest from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import app from '../../../src/app.ts'
import { encryptData } from '../../../src/services/crypto.ts'
import { deploy } from '../../../src/utils/constants.ts'
import { userSeeds } from '../../seeds/user.ts'

const server = app.listen()
const request = supertest.agent(server)
const adminRequest = supertest.agent(server)

let sid = null
let contestId: number | null = null
let futureContestId: number | null = null
let endedContestId: number | null = null

beforeAll(async () => {
  const adminLogin = await adminRequest
    .post('/api/account/login')
    .send({
      username: 'admin',
      password: await encryptData(deploy.adminInitPwd),
    })
  expect(adminLogin.status).toBe(200)

  const res = await request
    .post('/api/account/login')
    .send({
      username: 'primaryuser',
      password: await encryptData(userSeeds.primaryuser.pwd!),
    })
  expect(res.status).toBe(200)

  const createdContest = await adminRequest
    .post('/api/contests')
    .send({
      title: 'Solution Submit Contest',
      startsAt: new Date(Date.now() - 60_000).toISOString(),
      endsAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      isHidden: false,
      isPublic: true,
    })
  expect(createdContest.status).toBe(200)
  expect(createdContest.body.success).toBe(true)
  contestId = createdContest.body.data.contestId

  const updatedContest = await adminRequest
    .put(`/api/contests/${contestId}/configs`)
    .send({ problems: [ 1000 ] })
  expect(updatedContest.status).toBe(200)
  expect(updatedContest.body.success).toBe(true)

  const createdFutureContest = await adminRequest
    .post('/api/contests')
    .send({
      title: 'Solution Future Contest',
      startsAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      endsAt: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
      isHidden: false,
      isPublic: true,
    })
  expect(createdFutureContest.status).toBe(200)
  expect(createdFutureContest.body.success).toBe(true)
  futureContestId = createdFutureContest.body.data.contestId

  const updatedFutureContest = await adminRequest
    .put(`/api/contests/${futureContestId}/configs`)
    .send({ problems: [ 1000 ] })
  expect(updatedFutureContest.status).toBe(200)
  expect(updatedFutureContest.body.success).toBe(true)

  const createdEndedContest = await adminRequest
    .post('/api/contests')
    .send({
      title: 'Solution Ended Contest',
      startsAt: new Date(Date.now() - 2 * 60 * 60_000).toISOString(),
      endsAt: new Date(Date.now() - 60 * 60_000).toISOString(),
      isHidden: false,
      isPublic: true,
    })
  expect(createdEndedContest.status).toBe(200)
  expect(createdEndedContest.body.success).toBe(true)
  endedContestId = createdEndedContest.body.data.contestId

  const updatedEndedContest = await adminRequest
    .put(`/api/contests/${endedContestId}/configs`)
    .send({ problems: [ 1000 ] })
  expect(updatedEndedContest.status).toBe(200)
  expect(updatedEndedContest.body.success).toBe(true)

  const participate = await request
    .post(`/api/contests/${contestId}/participation`)
    .send({})
  expect(participate.status).toBe(200)
  expect(participate.body.success).toBe(true)

  const participateFuture = await request
    .post(`/api/contests/${futureContestId}/participation`)
    .send({})
  expect(participateFuture.status).toBe(200)
  expect(participateFuture.body.success).toBe(true)

  const participateEnded = await request
    .post(`/api/contests/${endedContestId}/participation`)
    .send({})
  expect(participateEnded.status).toBe(200)
  expect(participateEnded.body.success).toBe(true)
})

it('submit a solution', async () => {
  const code = `
    #include <iostream>

    using namespace std;

    int main () {
      return 0;
    }
  `
  let res = await request
    .post('/api/status/')
    .send({
      problem: 1000,
      code,
      language: Language.Cpp17,
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)
  sid = res.body.data.sid

  res = await request.get(`/api/status/${sid}`)

  expect(res.status).toBe(200)
  expect(res.body.data.code).toBe(code)

  const solution = await Solution.findOne({ sid }).lean()
  const problem = await Problem.findOne({ pid: 1000 }).select('_id').lean()
  const user = await User.findOne({ uid: userSeeds.primaryuser.uid }).select('_id').lean()
  expect(solution?.problem.equals(problem?._id)).toBe(true)
  expect(solution?.user.equals(user?._id)).toBe(true)
  expect(Object.hasOwn(solution ?? {}, 'pid')).toBe(false)
  expect(Object.hasOwn(solution ?? {}, 'uid')).toBe(false)
})

it('status fails to find one', async () => {
  const res = await request
    .get('/api/status/87654321')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('status fails to delete', async () => {
  const res = await request
    .del('/api/status/1000')

  expect(res.status).toBe(405)
})

it('status fails to update', async () => {
  const res = await request
    .put('/api/status/1000')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('can not see solution of another user', async () => {
  const res = await request
    .get('/api/status/1')

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
})

it('code is too long', async () => {
  const code = `
    #include <iostream>

    using namespace std;

    int main () {
      "${'a'.repeat(20000)}";
      return 0;
    }
  `
  const res = await request
    .post('/api/status/')
    .send({
      problem: 1000,
      code,
      language: Language.Cpp17,
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('code is too short', async () => {
  const code = '1;'
  const res = await request
    .post('/api/status/')
    .send({
      problem: 1000,
      code,
      language: Language.Cpp17,
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('contest submission rejects disallowed language', async () => {
  if (!contestId) {
    return expect.fail('No contestId from setup')
  }

  const configRes = await adminRequest
    .put(`/api/contests/${contestId}/configs`)
    .send({ allowedLanguages: [ Language.Cpp17 ] })

  expect(configRes.status).toBe(200)
  expect(configRes.body.success).toBe(true)

  const javaCode = `
    public class Main {
      public static void main(String[] args) {
        System.out.println(0);
      }
    }
  `

  const res = await request
    .post('/api/status/')
    .send({
      problem: 1000,
      contest: contestId,
      code: javaCode,
      language: Language.Java,
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
})

it('contest submission accepts allowed language', async () => {
  if (!contestId) {
    return expect.fail('No contestId from setup')
  }

  const code = `
    #include <iostream>

    int main() {
      std::cout << 0 << std::endl;
      return 0;
    }
  `

  const res = await request
    .post('/api/status/')
    .send({
      problem: 1000,
      contest: contestId,
      code,
      language: Language.Cpp17,
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(true)

  const solution = await Solution.findOne({ sid: res.body.data.sid }).lean()
  const contest = await Contest.findOne({ contestId }).select('_id').lean()
  expect(solution?.contest?.equals(contest?._id)).toBe(true)
  expect(Object.hasOwn(solution, 'mid')).toBe(false)
})

it('contest submission is rejected before the contest starts', async () => {
  if (!futureContestId) {
    return expect.fail('No futureContestId from setup')
  }

  const code = `
    #include <iostream>

    int main() {
      std::cout << 0 << std::endl;
      return 0;
    }
  `

  const res = await request
    .post('/api/status/')
    .send({
      problem: 1000,
      contest: futureContestId,
      code,
      language: Language.Cpp17,
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(403)
  expect(res.body.message).toBe('Permission denied')
})

it('contest submission is rejected after the contest ends', async () => {
  if (!endedContestId) {
    return expect.fail('No endedContestId from setup')
  }

  const code = `
    #include <iostream>

    int main() {
      std::cout << 0 << std::endl;
      return 0;
    }
  `

  const res = await request
    .post('/api/status/')
    .send({
      problem: 1000,
      contest: endedContestId,
      code,
      language: Language.Cpp17,
    })

  expect(res.status).toBe(200)
  expect(res.body.success).toBe(false)
  expect(res.body.code).toBe(400)
  expect(res.body.message).toBe('Contest is ended!')
})

afterAll(() => {
  server.close()
})
