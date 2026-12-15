import { expect, it } from 'vitest'
import { loadJudgerConfig } from '../src/config.ts'

it('loads judger defaults', () => {
  const config = loadJudgerConfig({})
  expect(config.mongodbURL).toBe('mongodb://localhost:27017/oj')
  expect(config.redisURL).toBe('redis://localhost:6379')
  expect(config.sandboxEndpoint).toBe('http://localhost:5050')
  expect(config.sandboxDataDir).toBe('/app/data')
})

it('supports Redis urls with database indexes', () => {
  const config = loadJudgerConfig({
    PTOJ_REDIS_URL: 'redis://localhost:6380/15',
  })
  expect(config.redisOptions.port).toBe(6380)
  expect(config.redisOptions.db).toBe(15)
})

it('loads database and testcase paths', () => {
  const config = loadJudgerConfig({
    PTOJ_MONGODB_URL: 'mongodb://localhost:27018/putong-tasks-test',
    PTOJ_DATA_DIR: '/tmp/putong-data',
    PTOJ_SANDBOX_DATA_DIR: '/sandbox-data',
  })
  expect(config.mongodbURL).toBe('mongodb://localhost:27018/putong-tasks-test')
  expect(config.dataDir).toBe('/tmp/putong-data')
  expect(config.sandboxDataDir).toBe('/sandbox-data')
})
