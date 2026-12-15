import { Language, problemType } from '@putong-oj/shared'
import { expect, it } from 'vitest'
import { buildJudgerTask } from '../src/services/submission.ts'

it('builds a judger task from database records', () => {
  const submission = buildJudgerTask(
    {
      sid: 42,
      pid: 1000,
      language: Language.Python,
      code: 'print("Hello")',
    },
    {
      pid: 1000,
      time: 1000,
      memory: 32768,
      type: problemType.SpecialJudge,
      code: 'checker code',
    },
    [ { uuid: 'testcase-1' } ],
    '/app/data',
  )

  expect(submission).toEqual({
    sid: 42,
    timeLimit: 1000,
    memoryLimit: 32768,
    testcases: [
      {
        uuid: 'testcase-1',
        input: { src: '/app/data/1000/testcase-1.in' },
        output: { src: '/app/data/1000/testcase-1.out' },
      },
    ],
    language: Language.Python,
    code: 'print("Hello")',
    type: problemType.SpecialJudge,
    additionCode: 'checker code',
  })
})
