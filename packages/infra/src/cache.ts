import type { Redis } from 'ioredis'
import type { Types } from 'mongoose'
import { createRedisKeyBuilder, getRedisClient } from './client.js'
import { LockKey, lockService } from './lock.js'

const DEFAULT_CACHE_TTL_SECONDS = 5

export interface CacheOptions {
  ttlSeconds?: number
}

export class Cache {
  private get client (): Redis {
    return getRedisClient()
  }

  public async get<T> (key: string): Promise<T | null> {
    const redisValue = await this.client.get(key)
    return this.tryDecode<T>(redisValue)
  }

  public async getOrCreate<T> (
    key: string,
    func: () => Promise<T>,
    opt?: CacheOptions,
  ): Promise<T> {
    let redisValue = await this.client.get(key)
    let value = this.tryDecode<T>(redisValue)

    if (value !== null) {
      return value
    }

    return await lockService.with(LockKey.cacheUpdate(key), async () => {
      redisValue = await this.client.get(key)
      value = this.tryDecode<T>(redisValue)

      if (value === null) {
        value = await func()

        const ttlSeconds = opt?.ttlSeconds ?? DEFAULT_CACHE_TTL_SECONDS
        await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds)
      }

      return value
    })
  }

  public async remove (key: string): Promise<void> {
    await this.client.del(key)
  }

  private tryDecode<T> (value: string | null): T | null {
    if (value === null) {
      return null
    }

    try {
      return JSON.parse(value) as T
    } catch {
      return null
    }
  }
}

export const cacheService = new Cache()

export class CacheKey {
  private static build = createRedisKeyBuilder('cache')

  public static settings (key: string) {
    return this.build('settings', key)
  }

  public static contestProblems (contest: Types.ObjectId, isJury: boolean) {
    return this.build('contest', contest.toString(), 'problems', isJury ? 'jury' : 'public')
  }

  public static contestRanklist (contest: Types.ObjectId, isJury: boolean) {
    return this.build('contest', contest.toString(), 'ranklist', isJury ? 'jury' : 'public')
  }

  public static problemStatistics (problem: Types.ObjectId) {
    return this.build('problem', problem.toString(), 'statistics')
  }

  public static userSubmissionHeatmap (user: Types.ObjectId) {
    return this.build('user', user.toString(), 'submission_heatmap')
  }
}
