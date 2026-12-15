import { expect, it } from 'vitest'
import { DEFAULT_MEMORY_LIMIT } from '../src/constants.ts'
import { createSandboxCmd } from '../src/sandbox/types.ts'

it('defaults stack limit to the memory limit', () => {
  const cmd = createSandboxCmd({ args: [ './a.out' ] })
  expect(cmd.memoryLimit).toBe(DEFAULT_MEMORY_LIMIT)
  expect(cmd.stackLimit).toBe(DEFAULT_MEMORY_LIMIT)
})

it('follows an explicit memory limit', () => {
  const cmd = createSandboxCmd({ args: [ './a.out' ], memoryLimit: 128 * 1024 * 1024 })
  expect(cmd.stackLimit).toBe(128 * 1024 * 1024)
})

it('keeps an explicit stack limit', () => {
  const cmd = createSandboxCmd({
    args: [ './a.out' ],
    memoryLimit: 512 * 1024 * 1024,
    stackLimit: 32 * 1024 * 1024,
  })
  expect(cmd.stackLimit).toBe(32 * 1024 * 1024)
})
