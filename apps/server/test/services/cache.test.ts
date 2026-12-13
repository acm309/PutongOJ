import { cacheService } from '@putong-oj/infra'
import test from 'ava'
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

test.beforeEach(async () => {
  await cleanupByPrefix()
})

test.afterEach.always(async () => {
  await cleanupByPrefix()
})

// ─── get ───────────────────────────────────────────────────────────────────

test.serial('get (miss)', async (t) => {
  const key = `${KEY_PREFIX}:get:miss`
  const result = await cacheService.get<string>(key)
  t.is(result, null)
})

test.serial('get (redis hit)', async (t) => {
  const key = `${KEY_PREFIX}:get:redis_hit`
  const expected = { data: 'from-redis' }
  await redis.set(key, JSON.stringify(expected), 'EX', 60)
  const result = await cacheService.get<typeof expected>(key)
  t.deepEqual(result, expected)
})

test.serial('get (invalid JSON in redis)', async (t) => {
  const key = `${KEY_PREFIX}:get:bad_json`
  await redis.set(key, '{ not json }{', 'EX', 60)
  const result = await cacheService.get<unknown>(key)
  t.is(result, null)
})

// ─── remove ────────────────────────────────────────────────────────────────

test.serial('remove', async (t) => {
  const key = `${KEY_PREFIX}:remove`

  await cacheService.getOrCreate(key, async () => ({ x: 1 }))
  await cacheService.remove(key)

  const redisVal = await redis.get(key)
  t.is(redisVal, null)

  await redis.set(key, JSON.stringify({ x: 2 }), 'EX', 60)
  const afterGet = await cacheService.get<{ x: number }>(key)
  t.deepEqual(afterGet, { x: 2 })
})

// ─── getOrCreate ───────────────────────────────────────────────────────────

test.serial('getOrCreate (factory called on miss)', async (t) => {
  const key = `${KEY_PREFIX}:getorcreate:factory`

  let callCount = 0
  const factory = async () => {
    callCount++
    return { value: 'created' }
  }

  const result = await cacheService.getOrCreate(key, factory)
  t.deepEqual(result, { value: 'created' })
  t.is(callCount, 1)

  // The second call should read the value back from Redis.
  const result2 = await cacheService.getOrCreate(key, factory)
  t.deepEqual(result2, { value: 'created' })
  t.is(callCount, 1) // still 1
})

test.serial('getOrCreate (redis hit)', async (t) => {
  const key = `${KEY_PREFIX}:getorcreate:redis_hit`
  const expected = { msg: 'already-in-redis' }
  await redis.set(key, JSON.stringify(expected), 'EX', 60)

  let callCount = 0
  const result = await cacheService.getOrCreate<typeof expected>(key, async () => {
    callCount++
    return { msg: 'should-not-be-reached' }
  })

  t.deepEqual(result, expected)
  t.is(callCount, 0)
})

test.serial('getOrCreate (custom ttlSeconds)', async (t) => {
  const key = `${KEY_PREFIX}:getorcreate:custom_ttl`
  const customTtlSeconds = 120

  const result = await cacheService.getOrCreate(
    key,
    async () => ({ ttl: 'custom' }),
    { ttlSeconds: customTtlSeconds },
  )
  t.deepEqual(result, { ttl: 'custom' })

  const ttl = await redis.ttl(key)
  t.true(ttl > 0 && ttl <= customTtlSeconds)
})

test.serial('getOrCreate (concurrent calls should only run one factory)', async (t) => {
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

  t.deepEqual(result1, { from: 'factory-once' })
  t.deepEqual(result2, { from: 'factory-once' })
  t.deepEqual(result3, { from: 'factory-once' })
  t.is(callCount, 1)

  const lockValue = await redis.get(`lock:cache_update:${key}`)
  t.is(lockValue, null)
})
