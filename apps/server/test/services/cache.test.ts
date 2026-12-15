import { cacheService } from '@putong-oj/infra'
import { afterEach, beforeEach, expect, it } from 'vitest'
import redis from '../../src/config/redis.ts'

const KEY_PREFIX = 'cache_test'

async function cleanupByPrefix (): Promise<void> {
  const dataKeys = await redis.keys(`${KEY_PREFIX}:*`)
  const lockKeys = await redis.keys(`lock:cache_update:${KEY_PREFIX}:*`)
  const keys = [ ...dataKeys, ...lockKeys ]
  if (keys.length > 0) {
    await redis.del(...keys)
  }
}

beforeEach(async () => {
  await cleanupByPrefix()
})

afterEach(async () => {
  await cleanupByPrefix()
})

// ─── get ───────────────────────────────────────────────────────────────────

it('get (miss)', async () => {
  const key = `${KEY_PREFIX}:get:miss`
  const result = await cacheService.get<string>(key)
  expect(result).toBe(null)
})

it('get (redis hit)', async () => {
  const key = `${KEY_PREFIX}:get:redis_hit`
  const expected = { data: 'from-redis' }
  await redis.set(key, JSON.stringify(expected), 'EX', 60)
  const result = await cacheService.get<typeof expected>(key)
  expect(result).toEqual(expected)
})

it('get (invalid JSON in redis)', async () => {
  const key = `${KEY_PREFIX}:get:bad_json`
  await redis.set(key, '{ not json }{', 'EX', 60)
  const result = await cacheService.get<unknown>(key)
  expect(result).toBe(null)
})

// ─── remove ────────────────────────────────────────────────────────────────

it('remove', async () => {
  const key = `${KEY_PREFIX}:remove`

  await cacheService.getOrCreate(key, async () => ({ x: 1 }))
  await cacheService.remove(key)

  const redisVal = await redis.get(key)
  expect(redisVal).toBe(null)

  await redis.set(key, JSON.stringify({ x: 2 }), 'EX', 60)
  const afterGet = await cacheService.get<{ x: number }>(key)
  expect(afterGet).toEqual({ x: 2 })
})

// ─── getOrCreate ───────────────────────────────────────────────────────────

it('getOrCreate (factory called on miss)', async () => {
  const key = `${KEY_PREFIX}:getorcreate:factory`

  let callCount = 0
  const factory = async () => {
    callCount++
    return { value: 'created' }
  }

  const result = await cacheService.getOrCreate(key, factory)
  expect(result).toEqual({ value: 'created' })
  expect(callCount).toBe(1)

  // The second call should read the value back from Redis.
  const result2 = await cacheService.getOrCreate(key, factory)
  expect(result2).toEqual({ value: 'created' })
  expect(callCount).toBe(1) // still 1
})

it('getOrCreate (redis hit)', async () => {
  const key = `${KEY_PREFIX}:getorcreate:redis_hit`
  const expected = { msg: 'already-in-redis' }
  await redis.set(key, JSON.stringify(expected), 'EX', 60)

  let callCount = 0
  const result = await cacheService.getOrCreate<typeof expected>(key, async () => {
    callCount++
    return { msg: 'should-not-be-reached' }
  })

  expect(result).toEqual(expected)
  expect(callCount).toBe(0)
})

it('getOrCreate (custom ttlSeconds)', async () => {
  const key = `${KEY_PREFIX}:getorcreate:custom_ttl`
  const customTtlSeconds = 120

  const result = await cacheService.getOrCreate(
    key,
    async () => ({ ttl: 'custom' }),
    { ttlSeconds: customTtlSeconds },
  )
  expect(result).toEqual({ ttl: 'custom' })

  const ttl = await redis.ttl(key)
  expect(ttl > 0 && ttl <= customTtlSeconds).toBe(true)
})

it('getOrCreate (concurrent calls should only run one factory)', async () => {
  const key = `${KEY_PREFIX}:getorcreate:concurrent`

  let callCount = 0
  const factory = async () => {
    callCount++
    await new Promise(resolve => setTimeout(resolve, 200))
    return { from: 'factory-once' }
  }

  const [ result1, result2, result3 ] = await Promise.all([
    cacheService.getOrCreate(key, factory),
    cacheService.getOrCreate(key, factory),
    cacheService.getOrCreate(key, factory),
  ])

  expect(result1).toEqual({ from: 'factory-once' })
  expect(result2).toEqual({ from: 'factory-once' })
  expect(result3).toEqual({ from: 'factory-once' })
  expect(callCount).toBe(1)

  const lockValue = await redis.get(`lock:cache_update:${key}`)
  expect(lockValue).toBe(null)
})
