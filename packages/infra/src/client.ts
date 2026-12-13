import type { RedisOptions } from 'ioredis'
import { Redis } from 'ioredis'

export type ConnectRedisOptions = {
  url: string
  options?: RedisOptions
  onConnected?: () => void
  onReconnecting?: (error: Error) => void
  onError?: (error: Error) => void
}

let redis: Redis | null = null

export function connectRedis (options: ConnectRedisOptions): Redis {
  if (!redis) {
    redis = options.options
      ? new Redis(options.url, options.options)
      : new Redis(options.url)
  }

  if (options.onConnected) {
    redis.on('connect', options.onConnected)
  }
  if (options.onReconnecting) {
    redis.on('reconnecting', options.onReconnecting)
  }
  if (options.onError) {
    redis.on('error', options.onError)
  }

  return redis
}

export function getRedisClient (): Redis {
  if (!redis) {
    throw new Error('Redis client is not initialized, call connectRedis() first')
  }
  return redis
}

export async function disconnectRedis (): Promise<void> {
  if (!redis) {
    return
  }
  await redis.quit()
  redis = null
}

export function createRedisKeyBuilder (prefix: string) {
  return (...parts: string[]) => {
    return [ prefix, ...parts ].join(':')
  }
}
