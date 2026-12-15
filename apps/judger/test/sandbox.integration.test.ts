import { expect } from 'vitest'
import { FileCache } from '../src/sandbox/file-cache.ts'
import { createClient, integrationTest } from './helpers.ts'

const fileContent = [
  'In the intricate dance of algorithms and the language of programming,',
  'the undefined variable is a transient anomaly waiting to be tamed.',
  'As programmers navigate the complexities of their craft,',
  'the quest for a well-defined codebase becomes a journey of discovery.',
].join(' ')

integrationTest('gets the sandbox version', async () => {
  const client = createClient()
  try {
    const version = await client.getVersion()
    expect(typeof version.buildVersion).toBe('string')
  } finally {
    await client.close()
  }
})

integrationTest('manages sandbox files', async () => {
  const client = createClient()
  try {
    const file = await client.uploadFile(fileContent)
    expect(typeof file.fileId).toBe('string')

    const downloaded = await client.downloadFile(file.fileId)
    expect(downloaded).toBe(fileContent)
    expect(await client.deleteFile(file.fileId)).toBe(true)
  } finally {
    await client.close()
  }
})

integrationTest('handles missing sandbox files', async () => {
  const client = createClient()
  try {
    expect(await client.downloadFile('nonexistent')).toBe(undefined)
    expect(await client.deleteFile('nonexistent')).toBe(false)
  } finally {
    await client.close()
  }
})

integrationTest('caches and replaces sandbox files', async () => {
  const client = createClient()
  try {
    const first = await client.uploadFile(fileContent)
    await client.cache.set('test', first)
    expect(await client.cache.get('test')).toEqual(first)

    const second = await client.uploadFile(`${fileContent} second`)
    await client.cache.set('test', second)
    expect(await client.cache.get('test')).toEqual(second)
  } finally {
    await client.close()
  }
})

integrationTest('recycles expired sandbox files', async () => {
  const client = createClient()
  try {
    const cache = new FileCache(client, {
      expire: 0.1,
      recycleGap: 0.05,
    })
    const file = await client.uploadFile(fileContent)
    await cache.set('expiring', file)
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(await cache.get('expiring')).toBe(undefined)
    await cache.close()
  } finally {
    await client.close()
  }
})

integrationTest('supports concurrent cache writes', async () => {
  const client = createClient()
  try {
    await Promise.all(Array.from({ length: 10 }, async (_, index) => {
      const key = `key${index}`
      const file = await client.uploadFile(key)
      await client.cache.set(key, file)
      expect(await client.cache.get(key)).toEqual(file)
    }))
  } finally {
    await client.close()
  }
})
