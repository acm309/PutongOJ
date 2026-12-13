import type { Redis } from 'ioredis'
import { randomUUID } from 'node:crypto'
import { createRedisKeyBuilder, getRedisClient } from './client.js'

const DEFAULT_LOCK_TTL_MS = 10_000
const DEFAULT_LOCK_RETRY_MS = 100
const DEFAULT_LOCK_MAX_RETRIES = 100

export interface LockOptions {
  ttlMs?: number
  retryMs?: number
  maxRetries?: number
}

const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`

export class Lock {
  private get client (): Redis {
    return getRedisClient()
  }

  public async with<T> (
    key: string,
    fn: () => Promise<T>,
    opt?: LockOptions,
  ): Promise<T> {
    const ttlMs = opt?.ttlMs ?? DEFAULT_LOCK_TTL_MS
    const retryMs = opt?.retryMs ?? DEFAULT_LOCK_RETRY_MS
    const maxRetries = opt?.maxRetries ?? DEFAULT_LOCK_MAX_RETRIES
    const token = randomUUID()

    let acquired = false
    for (let i = 0; i < maxRetries; i++) {
      const result = await this.client.set(key, token, 'PX', ttlMs, 'NX')
      if (result === 'OK') {
        acquired = true
        break
      }
      await new Promise(resolve => setTimeout(resolve, retryMs))
    }

    if (!acquired) {
      throw new Error(`Failed to acquire lock: ${key}`)
    }

    try {
      return await fn()
    } finally {
      await this.client.eval(RELEASE_SCRIPT, 1, key, token)
    }
  }
}

export const lockService = new Lock()

export class LockKey {
  private static build = createRedisKeyBuilder('lock')

  public static cacheUpdate (key: string) {
    return this.build('cache_update', key)
  }
}
