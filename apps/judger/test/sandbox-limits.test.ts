import test from 'ava'
import { DEFAULT_MEMORY_LIMIT } from '../src/constants.ts'
import { createSandboxCmd } from '../src/sandbox/types.ts'

test('defaults stack limit to the memory limit', (t) => {
  const cmd = createSandboxCmd({ args: [ './a.out' ] })
  t.is(cmd.memoryLimit, DEFAULT_MEMORY_LIMIT)
  t.is(cmd.stackLimit, DEFAULT_MEMORY_LIMIT)
})

test('follows an explicit memory limit', (t) => {
  const cmd = createSandboxCmd({ args: [ './a.out' ], memoryLimit: 128 * 1024 * 1024 })
  t.is(cmd.stackLimit, 128 * 1024 * 1024)
})

test('keeps an explicit stack limit', (t) => {
  const cmd = createSandboxCmd({
    args: [ './a.out' ],
    memoryLimit: 512 * 1024 * 1024,
    stackLimit: 32 * 1024 * 1024,
  })
  t.is(cmd.stackLimit, 32 * 1024 * 1024)
})
