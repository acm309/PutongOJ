import { JudgerResultSchema, JudgerTaskSchema, JudgerTestcaseSchema,
  JudgeStatus,
  Language,
  problemType } from '@putong-oj/shared'
import { expect, it } from 'vitest'

it('parses local, prepared and memory testcase files', () => {
  expect(JudgerTestcaseSchema.parse({
    uuid: 'local',
    input: { src: 'input' },
    output: { src: 'output' },
  })).toEqual({
    uuid: 'local',
    input: { src: 'input' },
    output: { src: 'output' },
  })
  expect(JudgerTestcaseSchema.parse({
    uuid: 'prepared',
    input: { fileId: 'input' },
    output: { fileId: 'output' },
  })).toEqual({
    uuid: 'prepared',
    input: { fileId: 'input' },
    output: { fileId: 'output' },
  })
  expect(JudgerTestcaseSchema.parse({
    uuid: 'memory',
    input: { content: 'input' },
    output: { content: 'output' },
  })).toEqual({
    uuid: 'memory',
    input: { content: 'input' },
    output: { content: 'output' },
  })
})

it('rejects invalid testcase files', () => {
  expect(() => {
    JudgerTestcaseSchema.parse({
      uuid: 'invalid',
      input: { invalid: 'input' },
      output: { invalid: 'output' },
    })
  }).toThrow()
})

it('applies Python-compatible task defaults', () => {
  const submission = JudgerTaskSchema.parse({
    sid: 1,
    timeLimit: 1000,
    memoryLimit: 32768,
    testcases: [],
    language: Language.Python,
    code: 'print("Hello")',
  })

  expect(submission.type).toBe(problemType.Traditional)
  expect(submission.additionCode).toBe('')
})

it('applies Python-compatible result defaults', () => {
  expect(JudgerResultSchema.parse({ sid: 1 })).toEqual({
    sid: 1,
    time: 0,
    memory: 0,
    testcases: [],
    judge: JudgeStatus.Pending,
    error: '',
  })
})
