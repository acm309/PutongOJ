import { Language } from '@putong-oj/shared'
import { expect, it } from 'vitest'
import { LanguageRegistry } from '../src/languages/registry.ts'

it('rejects duplicate language registration', () => {
  expect(() => {
    LanguageRegistry.register(Language.C, {
      sourceFilename: 'Main.c',
      compiledFilename: 'Main',
      needCompile: true,
      compileCmd: [],
      runCmd: [],
      timeFactor: 1,
      memoryFactor: 1,
    })
  }).toThrow()
})

it('rejects an unregistered language', () => {
  expect(() => LanguageRegistry.getConfig(-1 as Language)).toThrow()
})

it('keeps the Python language configuration', () => {
  const config = LanguageRegistry.getConfig(Language.Python)
  expect(config.sourceFilename).toBe('Main.py')
  expect(config.compiledFilename).toBe('Main.pyc')
  expect(config.runCmd).toEqual([ '/usr/bin/python3.11', 'Main.pyc' ])
})

it('keeps the Java language multipliers', () => {
  const config = LanguageRegistry.getConfig(Language.Java)
  expect(config.timeFactor).toBe(2)
  expect(config.memoryFactor).toBe(2)
})
